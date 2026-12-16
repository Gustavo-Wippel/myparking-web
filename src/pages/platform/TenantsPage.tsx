import { Alert, Button, Chip, Pagination, SearchField, Spinner, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, toApiError, type ApiError } from '../../api/api';
import type { Paged, TenantResponse, TenantStatus } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { formatCnpj, formatDate } from '../../utils/format';
import { ManagerForm } from './ManagerForm';
import { TenantForm } from './TenantForm';
import { TenantStatusDialog, type StatusAction } from './TenantStatusDialog';

const PAGE_SIZE = 20;
/** Quanto a busca espera o usuário parar de digitar antes de chamar a API (debounce). */
const SEARCH_DELAY_MS = 300;

const FILTERS: { key: string; label: string; status: TenantStatus | null }[] = [
  { key: 'todas', label: 'Todas', status: null },
  { key: 'ativas', label: 'Ativas', status: 'ACTIVE' },
  { key: 'suspensas', label: 'Suspensas', status: 'SUSPENDED' },
  { key: 'falhou', label: 'Falhou', status: 'FAILED' },
];

const STATUS_LOOK: Record<TenantStatus, { label: string; color: 'success' | 'warning' | 'danger' | 'default' }> = {
  ACTIVE: { label: 'Ativa', color: 'success' },
  SUSPENDED: { label: 'Suspensa', color: 'warning' },
  FAILED: { label: 'Falhou', color: 'danger' },
  PROVISIONING: { label: 'Criando', color: 'default' },
};

/**
 * Empresas (RF-03), a tela do Admin na "Plataforma". A busca, o filtro e a página ficam na URL
 * (`?q=demo&status=ativas&pagina=2`): o F5 e o voltar do navegador mantêm o que a pessoa via, e o link
 * pode ser copiado. A busca roda na API (T1.4), porque a lista é paginada: filtrar só a página
 * carregada esconderia as outras.
 */
export function TenantsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const filter = FILTERS.find((f) => f.key === params.get('status')) ?? FILTERS[0];
  const page = Math.max(1, Number(params.get('pagina')) || 1);

  // O que está no campo; a URL (e a chamada) só muda depois da pausa na digitação.
  const [typed, setTyped] = useState(q);
  const [result, setResult] = useState<Paged<TenantResponse> | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const [creating, setCreating] = useState(false);
  const [managerOf, setManagerOf] = useState<TenantResponse | null>(null);
  const [statusTarget, setStatusTarget] = useState<{ tenant: TenantResponse; action: StatusAction } | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function update(changes: Record<string, string | null>) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) {
            next.set(key, value);
          } else {
            next.delete(key);
          }
        }
        return next;
      },
      { replace: true },
    );
  }

  // O debounce: cada tecla reinicia o relógio; só a última, depois de 300 ms parado, muda a URL.
  useEffect(() => {
    const term = typed.trim();
    if (term === q) {
      return;
    }
    const timer = setTimeout(() => update({ q: term || null, pagina: null }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  // O voltar do navegador muda a URL por fora: o campo acompanha.
  useEffect(() => setTyped(q), [q]);

  useEffect(() => {
    // Uma resposta que chega depois de outra busca já ter começado é descartada (a ordem das respostas
    // não é garantida: a busca "de" pode voltar depois da "demo").
    let current = true;
    setError(null);
    api
      .get<Paged<TenantResponse>>('/platform/tenants', {
        params: { q: q || undefined, status: filter.status ?? undefined, page: page - 1, size: PAGE_SIZE },
      })
      .then((response) => current && setResult(response.data))
      .catch((failure: unknown) => current && setError(toApiError(failure)));
    return () => {
      current = false;
    };
  }, [q, filter.status, page, reload]);

  function changed(message: string) {
    setNotice(message);
    setReload((n) => n + 1);
  }

  async function reprocess(tenant: TenantResponse) {
    setRetrying(tenant.id);
    setError(null);
    try {
      const done = (await api.post<TenantResponse>(`/platform/tenants/${tenant.id}/reprocess`)).data;
      changed(done.status === 'ACTIVE' ? `${done.name} está ativa.` : `${done.name} falhou de novo. O log da API tem o motivo.`);
    } catch (failure) {
      setError(toApiError(failure));
    } finally {
      setRetrying(null);
    }
  }

  const rows = result?.content ?? [];
  const totalPages = result?.page.totalPages ?? 0;
  const filtering = q !== '' || filter.status !== null;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-2xl font-semibold">Empresas</h1>
          <p className="m-0 text-sm text-(--muted)">
            Cada Empresa tem o próprio banco de dados. Uma Empresa suspensa é recusada na próxima requisição.
          </p>
        </div>
        <Button variant="primary" onPress={() => setCreating(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Cadastrar Empresa
        </Button>
      </div>

      <div role="search" className="flex flex-wrap items-center justify-between gap-3">
        <SearchField aria-label="Buscar Empresa" value={typed} onChange={setTyped} fullWidth className="max-w-[420px] flex-[1_1_320px]">
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Nome, slug ou CNPJ" maxLength={100} />
            <SearchField.ClearButton aria-label="Limpar a busca" />
          </SearchField.Group>
        </SearchField>
        <ToggleButtonGroup
          aria-label="Filtrar por status"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[filter.key]}
          onSelectionChange={(keys) => {
            const key = [...keys][0];
            update({ status: key === 'todas' ? null : String(key), pagina: null });
          }}
        >
          {FILTERS.map((f) => (
            <ToggleButton key={f.key} id={f.key} size="sm">
              {f.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>

      {notice && (
        <Alert status="success" role="status">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{notice}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}
      <ErrorMessage error={error} />

      <div className="table-root table-root--primary">
        <div className="table__scroll-container">
          <table className="table__content w-full border-separate border-spacing-0" aria-label="Empresas">
            <thead className="table__header">
              <tr className="table__row">
                <th className="table__column w-[30%]" scope="col">Empresa</th>
                <th className="table__column w-[17%]" scope="col">CNPJ</th>
                <th className="table__column w-[10%]" scope="col">Status</th>
                <th className="table__column w-[12%]" scope="col">Cadastrada em</th>
                <th className="table__column w-[31%] text-right" scope="col">Ações</th>
              </tr>
            </thead>
            <tbody className="table__body">
              {rows.map((tenant) => (
                <tr className="table__row" key={tenant.id}>
                  <th className="table__cell text-left" scope="row">
                    <div className="flex flex-col leading-tight">
                      <span className="font-semibold">{tenant.name}</span>
                      <span className="font-mono text-xs font-normal text-(--muted)">{tenant.slug}</span>
                    </div>
                  </th>
                  <td className="table__cell font-mono text-[13px]">{formatCnpj(tenant.cnpj)}</td>
                  <td className="table__cell">
                    <Chip size="sm" variant="soft" color={STATUS_LOOK[tenant.status].color}>
                      <Chip.Label>{STATUS_LOOK[tenant.status].label}</Chip.Label>
                    </Chip>
                  </td>
                  <td className="table__cell">{formatDate(tenant.createdAt)}</td>
                  <td className="table__cell text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      {tenant.status === 'ACTIVE' && (
                        <>
                          <Button size="sm" variant="secondary" onPress={() => setManagerOf(tenant)}>
                            Cadastrar Gestor
                          </Button>
                          <Button size="sm" variant="danger-soft" onPress={() => setStatusTarget({ tenant, action: 'suspend' })}>
                            Suspender
                          </Button>
                        </>
                      )}
                      {tenant.status === 'SUSPENDED' && (
                        <Button size="sm" variant="secondary" onPress={() => setStatusTarget({ tenant, action: 'reactivate' })}>
                          Reativar
                        </Button>
                      )}
                      {tenant.status === 'FAILED' && (
                        <Button size="sm" variant="secondary" isPending={retrying === tenant.id} onPress={() => reprocess(tenant)}>
                          {retrying === tenant.id ? (
                            <>
                              <Spinner size="sm" color="current" />
                              Criando o banco…
                            </>
                          ) : (
                            'Reprocessar'
                          )}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result === null && !error && (
          <div className="flex justify-center p-10">
            <Spinner aria-label="Carregando" />
          </div>
        )}
        {result !== null && rows.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-(--muted)">
            <span className="font-semibold text-(--foreground)">
              {filtering ? 'Nenhuma Empresa encontrada' : 'Nenhuma Empresa cadastrada'}
            </span>
            <span>{filtering ? 'Confira o nome, o slug ou o CNPJ, ou mude o filtro de status.' : 'Cadastre a primeira para começar.'}</span>
          </div>
        )}
      </div>

      {result !== null && rows.length > 0 && (
        <Pagination size="sm" aria-label="Páginas">
          <Pagination.Summary>
            {filtering
              ? `${result.page.totalElements} ${result.page.totalElements === 1 ? 'Empresa encontrada' : 'Empresas encontradas'}`
              : `Página ${page} de ${totalPages}, ${PAGE_SIZE} por página`}
          </Pagination.Summary>
          {totalPages > 1 && (
            <Pagination.Content>
              <Pagination.Item>
                <Pagination.Previous aria-label="Página anterior" isDisabled={page <= 1} onPress={() => update({ pagina: String(page - 1) })}>
                  <Pagination.PreviousIcon />
                </Pagination.Previous>
              </Pagination.Item>
              {pageNumbers(page, totalPages).map((n, i) =>
                n === null ? (
                  <Pagination.Item key={`gap-${i}`}>
                    <Pagination.Ellipsis />
                  </Pagination.Item>
                ) : (
                  <Pagination.Item key={n}>
                    <Pagination.Link isActive={n === page} onPress={() => update({ pagina: n === 1 ? null : String(n) })}>
                      {n}
                    </Pagination.Link>
                  </Pagination.Item>
                ),
              )}
              <Pagination.Item>
                <Pagination.Next aria-label="Próxima página" isDisabled={page >= totalPages} onPress={() => update({ pagina: String(page + 1) })}>
                  <Pagination.NextIcon />
                </Pagination.Next>
              </Pagination.Item>
            </Pagination.Content>
          )}
        </Pagination>
      )}

      <TenantForm
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(tenant) =>
          changed(tenant.status === 'ACTIVE' ? `${tenant.name} foi cadastrada e está ativa.` : `${tenant.name} foi cadastrada, mas o banco falhou.`)
        }
      />
      <ManagerForm
        tenant={managerOf}
        onClose={() => setManagerOf(null)}
        onRegistered={(manager) => setNotice(`Convite enviado para ${manager.email}.`)}
      />
      <TenantStatusDialog
        target={statusTarget}
        onClose={() => setStatusTarget(null)}
        onChanged={(tenant) => changed(tenant.status === 'SUSPENDED' ? `${tenant.name} foi suspensa.` : `${tenant.name} foi reativada.`)}
      />
    </>
  );
}

/** A primeira, a última e as vizinhas da atual; `null` marca um salto (…). */
function pageNumbers(page: number, total: number): (number | null)[] {
  const wanted = [...new Set([1, page - 1, page, page + 1, total])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  wanted.forEach((n, i) => {
    if (i > 0 && n - wanted[i - 1] > 1) {
      result.push(null);
    }
    result.push(n);
  });
  return result;
}
