import { Alert, Button, Chip, Description, Label, ListBox, SearchField, Select, Spinner } from '@heroui/react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, toApiError, type ApiError } from '../../api/api';
import type { Brand, StayResponse, UnitResponse, VehicleCatalogResponse } from '../../api/types';
import { useSession } from '../../auth/session';
import { ErrorMessage } from '../../components/ErrorMessage';
import { formatDuration, formatMoment, formatMoney } from '../../utils/format';
import { normalize } from '../../utils/text';
import { CheckInForm } from './CheckInForm';
import { CheckoutDialog } from './CheckoutDialog';

const TYPE_LABEL = { CAR: 'Carro', MOTORCYCLE: 'Moto' } as const;

/**
 * Estadias em aberto (RF-06). A Unidade vem das que a Sessão alcança: o `GET /units` do Operador já traz só
 * as atribuídas a ele (RN-15 da análise 003). A escolhida fica na URL (`?unidade=3`), para o F5 manter.
 * A busca pela placa ou pelo veículo filtra no navegador (RN-09). O Consultor vê, sem Check-in e Checkout.
 */
export function StaysPage() {
  const { session } = useSession();
  const canAct = session?.role === 'MANAGER' || session?.role === 'OPERATOR';
  const [params, setParams] = useSearchParams();
  const [units, setUnits] = useState<UnitResponse[] | null>(null);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [stays, setStays] = useState<StayResponse[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [query, setQuery] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState<StayResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<UnitResponse[]>('/units')
      .then((response) => setUnits(response.data))
      .catch((failure: unknown) => setError(toApiError(failure)));
    if (canAct) {
      api
        .get<VehicleCatalogResponse>('/vehicle-catalog')
        .then((response) => setBrands(response.data.brands))
        .catch((failure: unknown) => setError(toApiError(failure)));
    }
  }, [canAct]);

  // A Unidade da URL é pedida à API mesmo fora da lista: a de outra pessoa responde 404, como uma que não
  // existe (RN-15 da análise 003), e a tela mostra isso em vez de trocar calada para outra Unidade.
  const selectedId = params.has('unidade') ? Number(params.get('unidade')) : units?.[0]?.id;
  const unit = units?.find((u) => u.id === selectedId) ?? null;
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (selectedId === undefined || units === null) {
      return;
    }
    let current = true;
    setStays(null);
    setError(null);
    setNotFound(false);
    api
      .get<StayResponse[]>(`/units/${selectedId}/stays`)
      .then((response) => current && setStays(response.data))
      .catch((failure: unknown) => {
        if (!current) return;
        const apiError = toApiError(failure);
        setNotFound(apiError.status === 404);
        setError(apiError);
      });
    return () => {
      current = false;
    };
  }, [selectedId, units]);

  const term = normalize(query.trim());
  const plateTerm = term.replace(/[^a-z0-9]/g, '');
  const rows = (stays ?? []).filter(
    (s) => !term || (plateTerm && s.licensePlate.toLowerCase().includes(plateTerm)) || normalize(`${s.brand} ${s.model}`).includes(term),
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <h1 className="m-0 text-2xl font-semibold">Estadias em aberto</h1>
          {units && units.length > 0 && (
            <Select
              className="min-w-[280px]"
              value={unit ? String(unit.id) : null}
              onChange={(value) => {
                setQuery('');
                setNotice(null);
                setParams({ unidade: String(value) }, { replace: true });
              }}
            >
              <Label>Unidade</Label>
              <Select.Trigger>
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Description>{session?.role === 'OPERATOR' ? 'Só as Unidades atribuídas a você.' : 'Todas as Unidades da Empresa.'}</Description>
              <Select.Popover>
                <ListBox>
                  {units.map((u) => (
                    <ListBox.Item key={u.id} id={String(u.id)} textValue={u.name}>
                      {u.name}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
          )}
        </div>
        {canAct && unit && !notFound && (
          <Button variant="primary" onPress={() => setCheckingIn(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Check-in
          </Button>
        )}
      </div>

      <ErrorMessage error={error} />
      {notice && (
        <Alert status="success" role="status">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{notice}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      {units !== null && units.length === 0 && (
        <Alert status="warning" role="status">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Nenhuma Unidade ao seu alcance.</Alert.Title>
            <Alert.Description>
              {session?.role === 'OPERATOR' ? 'Peça ao Gestor para atribuir Unidades a você.' : 'O Gestor ainda não criou nenhuma Unidade.'}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {unit && !notFound && (
        <>
          <div role="search">
            <SearchField fullWidth aria-label="Buscar Estadia" value={query} onChange={setQuery} className="max-w-[420px]">
              <SearchField.Group>
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="Placa ou veículo" />
                <SearchField.ClearButton aria-label="Limpar a busca" />
              </SearchField.Group>
            </SearchField>
          </div>
          <div className="table-root table-root--primary">
            <div className="table__scroll-container">
              <table className="table__content w-full border-separate border-spacing-0" aria-label="Estadias em aberto">
                <thead className="table__header">
                  <tr className="table__row">
                    <th className="table__column w-[16%]" scope="col">Placa</th>
                    <th className="table__column w-[26%]" scope="col">Veículo</th>
                    <th className="table__column w-[16%]" scope="col">Entrada</th>
                    <th className="table__column w-[12%]" scope="col">Tempo</th>
                    <th className="table__column w-[16%]" scope="col">Check-in por</th>
                    <th className="table__column w-[14%] text-right" scope="col">Ações</th>
                  </tr>
                </thead>
                <tbody className="table__body">
                  {rows.map((stay) => (
                    <tr className="table__row" key={stay.id}>
                      <th className="table__cell text-left" scope="row">
                        <span className="font-mono font-semibold tracking-wider">{stay.licensePlate}</span>
                      </th>
                      <td className="table__cell">
                        <div className="flex items-center gap-2">
                          <span>
                            {stay.brand} {stay.model}
                          </span>
                          <Chip size="sm" variant="soft">
                            <Chip.Label>{TYPE_LABEL[stay.vehicleType]}</Chip.Label>
                          </Chip>
                        </div>
                      </td>
                      <td className="table__cell">{formatMoment(stay.checkInAt)}</td>
                      <td className="table__cell">{formatDuration(stay.checkInAt)}</td>
                      <td className="table__cell">{stay.checkInBy ?? '—'}</td>
                      <td className="table__cell text-right">
                        {canAct ? (
                          <Button size="sm" variant="secondary" onPress={() => setCheckingOut(stay)}>
                            Checkout
                          </Button>
                        ) : (
                          <span className="text-xs text-(--muted)">Somente leitura</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stays === null && !error && (
              <div className="flex justify-center p-10">
                <Spinner aria-label="Carregando" />
              </div>
            )}
            {stays !== null && stays.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-(--muted)">
                <span className="font-semibold text-(--foreground)">Nenhuma Estadia em aberto</span>
                <span>Os veículos aparecem aqui depois do Check-in.</span>
              </div>
            )}
            {stays !== null && stays.length > 0 && rows.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-(--muted)">Nenhuma Estadia em aberto com essa placa nesta Unidade.</div>
            )}
          </div>
        </>
      )}

      <CheckInForm
        unit={checkingIn ? unit : null}
        brands={brands}
        onClose={() => setCheckingIn(false)}
        onCheckedIn={(stay) => {
          setStays((current) => [...(current ?? []), stay]);
          setNotice(`Check-in de ${stay.licensePlate} registrado.`);
        }}
      />
      <CheckoutDialog
        stay={checkingOut}
        unit={unit}
        onClose={() => setCheckingOut(null)}
        onCheckedOut={(closed) => {
          setStays((current) => (current ?? []).filter((s) => s.id !== closed.id));
          setNotice(`Checkout de ${closed.licensePlate}: ${formatMoney(closed.amount ?? 0)}.`);
        }}
      />
    </>
  );
}
