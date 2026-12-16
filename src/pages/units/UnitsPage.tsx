import { Alert, Button, Card, Description, Label, SearchField, Spinner, Switch } from '@heroui/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, toApiError, type ApiError } from '../../api/api';
import type { UnitRequest, UnitResponse } from '../../api/types';
import { canManage, useSession } from '../../auth/session';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Field } from '../../components/Field';
import { priceTablePath } from '../../routes';
import { normalize } from '../../utils/text';

const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

/** O formulário como foi digitado: as Vagas são texto até virar número no envio. */
type Draft = { name: string; address: string; city: string; state: string; car: string; motorcycle: string };
const BLANK: Draft = { name: '', address: '', city: '', state: '', car: '', motorcycle: '' };
const MAX_CAPACITY = 9999;

/** As regras e as mensagens do UnitRequest da API, para a tela ajudar antes de enviar; a API confere de novo. */
function problemsOf(draft: Draft): Partial<Record<keyof Draft, string>> {
  const problems: Partial<Record<keyof Draft, string>> = {};
  const text = (key: 'name' | 'address' | 'city', label: string, max: number, required: string) => {
    const value = draft[key].trim();
    if (!value) problems[key] = `${label} é ${required}`;
    else if (value.length > max) problems[key] = `${label} deve ter no máximo ${max} caracteres`;
  };
  text('name', 'Nome', 100, 'obrigatório');
  text('address', 'Endereço', 200, 'obrigatório');
  text('city', 'Cidade', 100, 'obrigatória');
  if (!UFS.includes(draft.state.trim().toUpperCase())) problems.state = 'UF deve ser uma das 27 siglas (ex.: SC)';
  // As Vagas: um inteiro de 0 a 9.999, com as mensagens do CapacityRequest da API.
  const spots = (key: 'car' | 'motorcycle', label: string) => {
    const value = draft[key].trim();
    if (!value) problems[key] = `Capacidade de ${label} é obrigatória`;
    else if (!/^\d+$/.test(value)) problems[key] = `Capacidade de ${label} deve ser um número inteiro, sem sinal`;
    else if (Number(value) > MAX_CAPACITY) problems[key] = `Capacidade de ${label} deve ser no máximo ${MAX_CAPACITY}`;
  };
  spots('car', 'carros');
  spots('motorcycle', 'motos');
  return problems;
}

/**
 * Unidades (RF-04): os pátios da Empresa da Sessão. A lista vem inteira (a API não pagina: uma Empresa tem
 * poucas), então a busca filtra no navegador (RN-09), sem maiúsculas nem acentos. O Gestor cria e edita; o
 * Consultor só vê, sem os botões.
 */
export function UnitsPage() {
  const { session } = useSession();
  const editable = canManage(session);
  const [units, setUnits] = useState<UnitResponse[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [query, setQuery] = useState('');
  // null: o formulário fechado; 'new': uma Unidade nova; um número: a Unidade em edição.
  const [editing, setEditing] = useState<'new' | number | null>(null);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [overCapacityAllowed, setOverCapacityAllowed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<UnitResponse[]>('/units')
      .then((response) => setUnits(response.data))
      .catch((failure: unknown) => setError(toApiError(failure)));
  }, []);

  function open(target: 'new' | UnitResponse) {
    setEditing(target === 'new' ? 'new' : target.id);
    setDraft(
      target === 'new'
        ? BLANK
        : {
            name: target.name,
            address: target.address,
            city: target.city,
            state: target.state,
            car: String(target.capacity.car),
            motorcycle: String(target.capacity.motorcycle),
          },
    );
    setOverCapacityAllowed(target === 'new' ? false : target.overCapacityAllowed);
    setSubmitted(false);
    setSaveError(null);
    setNotice(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(problemsOf(draft)).length > 0 || editing === null) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      // A API tira os espaços das pontas e põe a UF em maiúsculas (UnitRequest); a tela manda como foi digitado.
      // A Ocupação não é conferida aqui: ela muda a cada Check-in, e quem decide é a API, com a trava (409).
      const body: UnitRequest = {
        name: draft.name,
        address: draft.address,
        city: draft.city,
        state: draft.state,
        capacity: { car: Number(draft.car), motorcycle: Number(draft.motorcycle) },
        overCapacityAllowed,
      };
      const saved =
        editing === 'new'
          ? (await api.post<UnitResponse>('/units', body)).data
          : (await api.put<UnitResponse>(`/units/${editing}`, body)).data;
      setUnits((current) =>
        [...(current ?? []).filter((unit) => unit.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      );
      setNotice(
        editing === 'new'
          ? `${saved.name} criada. Defina a Tabela de preços dela antes do primeiro Check-in.`
          : `${saved.name} atualizada.`,
      );
      setEditing(null);
    } catch (failure) {
      setSaveError(toApiError(failure));
    } finally {
      setSaving(false);
    }
  }

  const local = submitted ? problemsOf(draft) : {};
  const term = normalize(query.trim());
  const rows = (units ?? []).filter((unit) => !term || normalize(`${unit.name} ${unit.address} ${unit.city}`).includes(term));
  // O nome do campo na API: as Vagas chegam como capacity.car e capacity.motorcycle nos erros de validação.
  const apiName = (key: keyof Draft) => (key === 'car' || key === 'motorcycle' ? `capacity.${key}` : key);
  const field = (key: keyof Draft, label: string, span: string, numeric = false) => (
    <div className={span}>
      <Field
        label={label}
        name={apiName(key)}
        inputMode={numeric ? 'numeric' : undefined}
        value={draft[key]}
        onChange={(value) => setDraft((current) => ({ ...current, [key]: value }))}
        error={saveError}
        localError={local[key]}
      />
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-2xl font-semibold">Unidades</h1>
          <p className="m-0 text-sm text-(--muted)">
            Os pátios {session?.tenantName ? `de ${session.tenantName}` : 'da Empresa'}. Cada Unidade tem a própria Tabela de preços.
          </p>
        </div>
        {editable && editing === null && (
          <Button variant="primary" onPress={() => open('new')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Nova Unidade
          </Button>
        )}
      </div>

      {notice && editing === null && (
        <Alert status="success" role="status">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{notice}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      {editable && editing !== null && (
        <Card>
          <form onSubmit={save} noValidate aria-label={editing === 'new' ? 'Nova Unidade' : 'Editar Unidade'}>
            <Card.Header>
              <h2 className="text-lg font-semibold">{editing === 'new' ? 'Nova Unidade' : 'Editar Unidade'}</h2>
            </Card.Header>
            <Card.Content className="grid grid-cols-4 gap-4 py-4">
              {(saveError?.fieldErrors.length ?? 0) === 0 && (
                <div className="col-span-4">
                  <ErrorMessage error={saveError} />
                </div>
              )}
              {field('name', 'Nome', 'col-span-2')}
              {field('address', 'Endereço', 'col-span-2')}
              {field('city', 'Cidade', 'col-span-3')}
              {field('state', 'UF', 'col-span-1')}
              {field('car', 'Vagas de carro', 'col-span-2', true)}
              {field('motorcycle', 'Vagas de moto', 'col-span-2', true)}
              <div className="col-span-4">
                <Switch isSelected={overCapacityAllowed} onChange={setOverCapacityAllowed}>
                  <Switch.Content>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                    <div className="flex flex-col">
                      <Label>Permitir Check-in acima da Capacidade</Label>
                      <Description>
                        Desligado, a Unidade lotada recusa o Check-in. Ligado, o Check-in passa e o excedente aparece no Início.
                      </Description>
                    </div>
                  </Switch.Content>
                </Switch>
              </div>
            </Card.Content>
            <Card.Footer className="justify-end gap-2">
              <Button variant="tertiary" onPress={() => setEditing(null)} isDisabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" isPending={saving}>
                {saving ? (
                  <>
                    <Spinner size="sm" color="current" />
                    Salvando…
                  </>
                ) : (
                  'Salvar'
                )}
              </Button>
            </Card.Footer>
          </form>
        </Card>
      )}

      <div role="search">
        <SearchField fullWidth aria-label="Buscar Unidade" value={query} onChange={setQuery} className="max-w-[420px]">
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Nome, endereço ou cidade" />
            <SearchField.ClearButton aria-label="Limpar a busca" />
          </SearchField.Group>
        </SearchField>
      </div>

      <ErrorMessage error={error} />

      <div className="table-root table-root--primary">
        <div className="table__scroll-container">
          <table className="table__content w-full border-separate border-spacing-0" aria-label="Unidades">
            <thead className="table__header">
              <tr className="table__row">
                <th className="table__column w-[22%]" scope="col">Unidade</th>
                <th className="table__column w-[26%]" scope="col">Endereço</th>
                <th className="table__column w-[14%]" scope="col">Cidade</th>
                <th className="table__column w-[16%]" scope="col">Vagas</th>
                <th className="table__column w-[22%] text-right" scope="col">Ações</th>
              </tr>
            </thead>
            <tbody className="table__body">
              {rows.map((unit) => (
                <tr className="table__row" key={unit.id}>
                  <th className="table__cell text-left font-semibold" scope="row">
                    {unit.name}
                  </th>
                  <td className="table__cell">{unit.address}</td>
                  <td className="table__cell">
                    {unit.city}/{unit.state}
                  </td>
                  <td className="table__cell">
                    <span>{unit.capacity.car} carros · {unit.capacity.motorcycle} motos</span>
                    {unit.overCapacityAllowed && <span className="block text-xs text-(--muted)">aceita acima da Capacidade</span>}
                  </td>
                  <td className="table__cell text-right">
                    <div className="flex justify-end gap-2">
                      <Link className="button button--sm button--secondary" to={priceTablePath(unit.id)}>
                        Tabela de preços
                      </Link>
                      {editable && (
                        <Button size="sm" variant="tertiary" onPress={() => open(unit)}>
                          Editar
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {units === null && !error && (
          <div className="flex justify-center p-10">
            <Spinner aria-label="Carregando" />
          </div>
        )}
        {units !== null && units.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-(--muted)">
            <span className="font-semibold text-(--foreground)">Nenhuma Unidade ainda</span>
            <span>{editable ? 'Crie a primeira Unidade e defina a Tabela de preços dela.' : 'O Gestor ainda não criou nenhuma Unidade.'}</span>
          </div>
        )}
        {units !== null && units.length > 0 && rows.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-(--muted)">Nada encontrado para essa busca. Confira o nome ou o endereço.</div>
        )}
      </div>
    </>
  );
}
