import { Alert, Button, Card, Chip, Spinner } from '@heroui/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { api, toApiError, type ApiError } from '../../api/api';
import type { PriceTableResponse, Rates, UnitResponse } from '../../api/types';
import { canManage, useSession } from '../../auth/session';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Field } from '../../components/Field';
import { ROUTES } from '../../routes';
import { formatDateTime, formatMoney, moneyInput, parseMoney } from '../../utils/format';

type Kind = 'car' | 'motorcycle';
type RateKey = keyof Rates;
type Draft = Record<Kind, Record<RateKey, string>>;

const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'car', label: 'Carro' },
  { kind: 'motorcycle', label: 'Moto' },
];

/** Os campos de um tipo de veículo, com o nome que a API usa no corpo e nos erros (`car.dailyCap`). */
const FIELDS: { key: RateKey; label: string; money: boolean }[] = [
  { key: 'toleranceMinutes', label: 'Tolerância (min)', money: false },
  { key: 'firstHourPrice', label: 'Primeira hora (R$)', money: true },
  { key: 'fractionMinutes', label: 'Fração (min)', money: false },
  { key: 'fractionPrice', label: 'Preço da fração (R$)', money: true },
  { key: 'dailyCap', label: 'Teto diário (R$)', money: true },
];

const EMPTY_RATES: Record<RateKey, string> = {
  toleranceMinutes: '',
  firstHourPrice: '',
  fractionMinutes: '',
  fractionPrice: '',
  dailyCap: '',
};

function draftOf(table: PriceTableResponse | null): Draft {
  if (!table) {
    return { car: { ...EMPTY_RATES }, motorcycle: { ...EMPTY_RATES } };
  }
  const typed = (rates: Rates): Record<RateKey, string> => ({
    toleranceMinutes: String(rates.toleranceMinutes),
    firstHourPrice: moneyInput(rates.firstHourPrice),
    fractionMinutes: String(rates.fractionMinutes),
    fractionPrice: moneyInput(rates.fractionPrice),
    dailyCap: moneyInput(rates.dailyCap),
  });
  return { car: typed(table.car), motorcycle: typed(table.motorcycle) };
}

/** As regras e as mensagens do PriceRatesRequest da API (RN-11 da análise 002); a API confere de novo. */
function problemsOf(values: Record<RateKey, string>): Partial<Record<RateKey, string>> {
  const problems: Partial<Record<RateKey, string>> = {};
  const minutes = (key: RateKey, label: string, min: number) => {
    const text = values[key].trim();
    if (text === '') problems[key] = `${label} é obrigatória`;
    else if (!/^\d+$/.test(text) || Number(text) < min || Number(text) > 1440) problems[key] = `${label} deve ser de ${min} a 1440 minutos`;
  };
  const money = (key: RateKey, label: string) => {
    const text = values[key].trim();
    if (text === '') problems[key] = `${label} é obrigatório`;
    else if (/^\d+,\d{3,}$/.test(text)) problems[key] = `${label} deve ter no máximo duas casas decimais`;
    else if (parseMoney(text) === null) problems[key] = `${label} deve ser de 0,00 a 9.999,99`;
  };
  minutes('toleranceMinutes', 'Tolerância', 0);
  money('firstHourPrice', 'Valor da primeira hora');
  minutes('fractionMinutes', 'Duração da Fração', 1);
  money('fractionPrice', 'Valor da Fração');
  money('dailyCap', 'Teto diário');
  const first = parseMoney(values.firstHourPrice);
  const cap = parseMoney(values.dailyCap);
  if (!problems.firstHourPrice && !problems.dailyCap && first !== null && cap !== null && cap < first) {
    problems.dailyCap = 'Teto diário deve ser maior ou igual ao valor da primeira hora';
  }
  return problems;
}

function bodyOf(values: Record<RateKey, string>): Rates {
  return {
    toleranceMinutes: Number(values.toleranceMinutes.trim()),
    firstHourPrice: parseMoney(values.firstHourPrice)!,
    fractionMinutes: Number(values.fractionMinutes.trim()),
    fractionPrice: parseMoney(values.fractionPrice)!,
    dailyCap: parseMoney(values.dailyCap)!,
  };
}

/**
 * A Tabela de preços de uma Unidade (RF-04). O `PUT` cria uma versão nova, que passa a ser a vigente;
 * as anteriores ficam no banco, e cada Estadia guarda a versão com que entrou (RN-06). Os valores
 * aparecem em reais pelo `Intl.NumberFormat`, e o "vigente desde" no fuso do navegador.
 */
export function PriceTablePage() {
  const { unitId } = useParams();
  const { session } = useSession();
  const editable = canManage(session);
  const [unit, setUnit] = useState<UnitResponse | null>(null);
  // undefined: carregando; null: a Unidade ainda não tem tabela (404 PRICE_TABLE_NOT_FOUND).
  const [table, setTable] = useState<PriceTableResponse | null | undefined>(undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(draftOf(null));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [savedNow, setSavedNow] = useState(false);

  useEffect(() => {
    api
      .get<UnitResponse>(`/units/${unitId}`)
      .then((response) => setUnit(response.data))
      .catch((failure: unknown) => setError(toApiError(failure)));
    api
      .get<PriceTableResponse>(`/units/${unitId}/price-table`)
      .then((response) => setTable(response.data))
      .catch((failure: unknown) => {
        const apiError = toApiError(failure);
        if (apiError.code === 'PRICE_TABLE_NOT_FOUND') {
          setTable(null);
          // Sem tabela, o Gestor já começa pelo formulário da primeira versão.
          setEditing(true);
        } else {
          setError(apiError);
        }
      });
  }, [unitId]);

  function open() {
    setDraft(draftOf(table ?? null));
    setSubmitted(false);
    setSaveError(null);
    setSavedNow(false);
    setEditing(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (KINDS.some(({ kind }) => Object.keys(problemsOf(draft[kind])).length > 0)) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const saved = (
        await api.put<PriceTableResponse>(`/units/${unitId}/price-table`, {
          car: bodyOf(draft.car),
          motorcycle: bodyOf(draft.motorcycle),
        })
      ).data;
      setTable(saved);
      setSavedNow(true);
      setEditing(false);
    } catch (failure) {
      setSaveError(toApiError(failure));
    } finally {
      setSaving(false);
    }
  }

  const showForm = editable && editing;
  return (
    <>
      <Link className="link text-sm" to={ROUTES.units}>
        ← Unidades
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-2xl font-semibold">Tabela de preços{unit ? `: ${unit.name}` : ''}</h1>
          <p className="m-0 text-sm text-(--muted)">
            Cada Estadia usa a versão vigente no Check-in. Uma versão nova vale para as próximas entradas; as Estadias em aberto
            seguem a versão com que entraram.
          </p>
        </div>
        {editable && table && !editing && (
          <Button variant="primary" onPress={open}>
            Definir nova versão
          </Button>
        )}
      </div>

      <ErrorMessage error={error} />
      {savedNow && (
        <Alert status="success" role="status">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Nova versão salva. Ela já é a vigente.</Alert.Title>
            <Alert.Description>Vale para os próximos Check-ins. A versão anterior fica guardada no histórico do banco.</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {table === null && (
        <Alert status="warning" role="status">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>A Unidade ainda não tem Tabela de preços.</Alert.Title>
            <Alert.Description>Sem tabela, a Unidade não aceita Check-in.</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {table === undefined && !error && (
        <div className="flex justify-center p-10">
          <Spinner aria-label="Carregando" />
        </div>
      )}

      {showForm && (
        <Card>
          <form onSubmit={save} noValidate aria-label="Nova versão">
            <Card.Header>
              <h2 className="text-lg font-semibold">{table ? 'Nova versão' : 'Primeira versão'}</h2>
              <Card.Description>Valores em reais, com até duas casas (14,00). Minutos em números inteiros.</Card.Description>
            </Card.Header>
            <Card.Content className="grid grid-cols-2 gap-6 py-4">
              {(saveError?.fieldErrors.length ?? 0) === 0 && (
                <div className="col-span-2">
                  <ErrorMessage error={saveError} />
                </div>
              )}
              {KINDS.map(({ kind, label }) => {
                const local = submitted ? problemsOf(draft[kind]) : {};
                return (
                  <fieldset key={kind} className="m-0 min-w-0 border-0 p-0">
                    <legend className="mb-3 font-semibold">{label}</legend>
                    <div className="grid grid-cols-2 gap-3">
                      {FIELDS.map(({ key, label: fieldLabel, money }) => (
                        <Field
                          key={key}
                          label={fieldLabel}
                          name={`${kind}.${key}`}
                          value={draft[kind][key]}
                          onChange={(value) => setDraft((current) => ({ ...current, [kind]: { ...current[kind], [key]: value } }))}
                          error={saveError}
                          // A regra entre dois campos volta da API num nome próprio; a tela a mostra no Teto diário.
                          localError={local[key] ?? (key === 'dailyCap' ? saveError?.fieldError(`${kind}.dailyCapAtLeastFirstHour`) : undefined)}
                          inputMode={money ? 'text' : 'numeric'}
                        />
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </Card.Content>
            <Card.Footer className="justify-end gap-2">
              {table && (
                <Button variant="tertiary" onPress={() => setEditing(false)} isDisabled={saving}>
                  Cancelar
                </Button>
              )}
              <Button type="submit" variant="primary" isPending={saving}>
                {saving ? (
                  <>
                    <Spinner size="sm" color="current" />
                    Salvando…
                  </>
                ) : table ? (
                  'Salvar nova versão'
                ) : (
                  'Salvar tabela'
                )}
              </Button>
            </Card.Footer>
          </form>
        </Card>
      )}

      {table && (
        <Card aria-label="Tabela vigente">
          <Card.Header className="flex-row flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Tabela vigente</h2>
            <Chip size="sm" variant="soft" color="success">
              <Chip.Label>Vigente desde {formatDateTime(table.validFrom)}</Chip.Label>
            </Chip>
          </Card.Header>
          <Card.Content>
            <div className="table-root table-root--secondary">
              <table className="table__content w-full border-separate border-spacing-0" aria-label="Valores da tabela vigente">
                <thead className="table__header">
                  <tr className="table__row">
                    <th className="table__column w-1/2" scope="col">Regra</th>
                    <th className="table__column w-1/4 text-right" scope="col">Carro</th>
                    <th className="table__column w-1/4 text-right" scope="col">Moto</th>
                  </tr>
                </thead>
                <tbody className="table__body">
                  {rulesOf(table).map((rule) => (
                    <tr className="table__row" key={rule.rule}>
                      <th className="table__cell text-left" scope="row">
                        <div className="flex flex-col">
                          <span>{rule.rule}</span>
                          {rule.hint && <span className="text-xs font-normal text-(--muted)">{rule.hint}</span>}
                        </div>
                      </th>
                      <td className="table__cell text-right">{rule.car}</td>
                      <td className="table__cell text-right">{rule.motorcycle}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card.Content>
        </Card>
      )}
    </>
  );
}

function rulesOf(table: PriceTableResponse) {
  const fraction = (rates: Rates) => `${formatMoney(rates.fractionPrice)} a cada ${rates.fractionMinutes} min`;
  return [
    { rule: 'Tolerância', hint: 'Saiu dentro dela, não paga', car: `${table.car.toleranceMinutes} min`, motorcycle: `${table.motorcycle.toleranceMinutes} min` },
    { rule: 'Primeira hora', hint: '', car: formatMoney(table.car.firstHourPrice), motorcycle: formatMoney(table.motorcycle.firstHourPrice) },
    { rule: 'Fração', hint: 'Cada período depois da primeira hora', car: fraction(table.car), motorcycle: fraction(table.motorcycle) },
    { rule: 'Teto diário', hint: 'O máximo por 24 horas', car: formatMoney(table.car.dailyCap), motorcycle: formatMoney(table.motorcycle.dailyCap) },
  ];
}
