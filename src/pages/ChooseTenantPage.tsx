import { Avatar, Card, SearchField } from '@heroui/react';
import { useState } from 'react';
import { api, toApiError, type ApiError } from '../api/api';
import type { SessionResponse, TenantChoiceResponse } from '../api/types';
import { ErrorMessage } from '../components/ErrorMessage';
import { normalize } from '../utils/text';

interface Option {
  /** O slug da Empresa, ou null para a "Plataforma". */
  tenant: string | null;
  title: string;
  subtitle: string;
  initials: string;
  slug: string;
}

/**
 * A escolha da Empresa (RN-06 da análise 003, ADR 0020): a "Plataforma" e as Empresas ativas para o Admin,
 * as Empresas do Consultor. O Admin tem a busca, que filtra no navegador, porque a lista inteira já veio
 * no login (RN-09). Trocar de Empresa depois é sair e entrar de novo (RN-03).
 */
export function ChooseTenant({
  choice,
  onOpened,
  onBack,
}: {
  choice: TenantChoiceResponse;
  onOpened: (session: SessionResponse) => void;
  onBack: () => void;
}) {
  const admin = choice.platform;
  const [query, setQuery] = useState('');
  const [entering, setEntering] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const options: Option[] = [
    ...(admin
      ? [{ tenant: null, slug: '', title: 'Plataforma', subtitle: 'Cadastrar, suspender e reativar Empresas', initials: 'MP' }]
      : []),
    ...choice.tenants.map((tenant) => ({
      tenant: tenant.slug,
      slug: tenant.slug,
      title: tenant.name,
      subtitle: admin ? 'Entrar como Admin, com os poderes do Gestor' : 'Consultor: somente leitura',
      initials: initialsOf(tenant.name),
    })),
  ];
  const term = normalize(query.trim());
  const visible = options.filter((option) => !term || normalize(option.title).includes(term) || option.slug.includes(term));

  async function enter(option: Option) {
    setEntering(true);
    setError(null);
    try {
      const response = await api.post<SessionResponse>('/auth/login/tenant', { ticket: choice.ticket, tenant: option.tenant });
      onOpened(response.data);
    } catch (failure) {
      // Por exemplo, o tíquete vencido (INVALID_LOGIN_TICKET): volte ao login e digite a senha de novo.
      setError(toApiError(failure));
      setEntering(false);
    }
  }

  return (
    <Card className="w-full max-w-[440px]">
      <Card.Header>
        <h1 className="text-xl font-semibold">Onde você quer entrar?</h1>
        <Card.Description>
          {admin
            ? 'Como Admin da plataforma, você entra na Plataforma ou em uma Empresa ativa. Para trocar depois, saia e entre de novo.'
            : 'Você presta serviço a mais de uma Empresa. Para trocar depois, saia e entre de novo.'}
        </Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col gap-3">
        <ErrorMessage error={error} />
        {admin && (
          <SearchField fullWidth aria-label="Buscar Empresa" value={query} onChange={setQuery} autoFocus>
            <SearchField.Group>
              <SearchField.SearchIcon />
              <SearchField.Input placeholder="Buscar Empresa pelo nome ou slug" />
              <SearchField.ClearButton aria-label="Limpar a busca" />
            </SearchField.Group>
          </SearchField>
        )}
        <nav aria-label="Empresas" className="flex max-h-[360px] flex-col gap-2 overflow-y-auto">
        {visible.map((option) => (
          <button
            key={option.slug || 'plataforma'}
            type="button"
            disabled={entering}
            onClick={() => enter(option)}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-(--border) bg-(--surface) px-4 py-3.5 text-left text-(--foreground) hover:bg-(--surface-hover) disabled:cursor-wait disabled:opacity-60"
          >
            <Avatar size="sm" variant="soft">
              <Avatar.Fallback color="accent">{option.initials}</Avatar.Fallback>
            </Avatar>
            <span className="flex flex-1 flex-col leading-snug">
              <span className="text-sm font-semibold">{option.title}</span>
              <span className="text-xs text-(--muted)">{option.subtitle}</span>
            </span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        ))}
        {visible.length === 0 && <p className="p-4 text-center text-sm text-(--muted)">Nenhuma Empresa ativa com esse nome.</p>}
        </nav>
      </Card.Content>
      <Card.Footer className="justify-center">
        <button type="button" className="link cursor-pointer" onClick={onBack}>
          Voltar ao login
        </button>
      </Card.Footer>
    </Card>
  );
}

/** "Estacionamento Demo A" vira "DA", como no design. */
function initialsOf(name: string): string {
  return name
    .replace(/^(Estacionamento|Parking|Rede|Garagem|Park) /, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}
