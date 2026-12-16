import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api/api';
import type { SessionResponse } from '../api/types';
import { ROUTES } from '../routes';

/**
 * A Sessão no front, sem guardar token nenhum. O JWT está no cookie HttpOnly, que o JavaScript nem consegue
 * ler (ADR 0012): o navegador o manda sozinho. O que a tela sabe de quem está logado vem do GET /auth/me,
 * a fonte da verdade, chamado na abertura e depois de um F5. Nada vai para o localStorage.
 */
interface SessionState {
  /** undefined: ainda perguntando à API; null: ninguém logado. */
  session: SessionResponse | null | undefined;
  /** Depois do login: a resposta do login já é a Sessão, sem outro /auth/me. */
  signedIn: (session: SessionResponse) => void;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionResponse | null | undefined>(undefined);

  useEffect(() => {
    let current = true;
    api
      .get<SessionResponse>('/auth/me')
      .then((response) => current && setSession(response.data))
      // 401 (ninguém logado) ou a API fora do ar: as telas logadas levam ao login.
      .catch(() => current && setSession(null));
    return () => {
      current = false;
    };
  }, []);

  const signedIn = useCallback((opened: SessionResponse) => setSession(opened), []);

  const logout = useCallback(async () => {
    // A API encerra a Sessão no banco (o token deixa de valer na hora) e apaga o cookie.
    await api.post('/auth/logout').catch(() => undefined);
    // Uma navegação completa: nenhum dado da Sessão que acabou fica na memória.
    window.location.replace(ROUTES.login);
  }, []);

  return <SessionContext value={{ session, signedIn, logout }}>{children}</SessionContext>;
}

export function useSession(): SessionState {
  const state = use(SessionContext);
  if (!state) {
    throw new Error('useSession fora do SessionProvider');
  }
  return state;
}

/** Os rótulos do Perfil na barra de cima. O Admin numa Empresa tem o role MANAGER, mas aparece como Admin. */
export function roleLabel(session: SessionResponse): string {
  if (session.role === 'PLATFORM_ADMIN' || session.platformAdmin) {
    return 'Admin';
  }
  return { MANAGER: 'Gestor', OPERATOR: 'Operador', CONSULTANT: 'Consultor' }[session.role];
}

export interface MenuItem {
  label: string;
  to: string;
}

/**
 * O menu por Perfil (RN-01, a matriz de permissões da análise 003). Esconder uma tela é só conforto:
 * quem decide é a API, e uma chamada sem permissão continua recebendo 403.
 */
export function menuOf(session: SessionResponse): MenuItem[] {
  const home = { label: 'Início', to: ROUTES.home };
  const units = { label: 'Unidades', to: ROUTES.units };
  const team = { label: 'Equipe', to: ROUTES.team };
  const stays = { label: 'Estadias', to: ROUTES.stays };
  switch (session.role) {
    case 'PLATFORM_ADMIN':
      return [{ label: 'Empresas', to: ROUTES.tenants }];
    case 'MANAGER':
      return [home, units, team, stays];
    case 'OPERATOR':
      return [home, stays];
    case 'CONSULTANT':
      return [home, units, stays];
  }
}

/**
 * A primeira tela depois do login: a primeira do menu. Na Empresa, o Início com as Vagas, para os três Perfis
 * (plano 004, T8.2; antes, o Consultor ia às Estadias e os outros à primeira do menu). Na Plataforma, Empresas.
 */
export function homeOf(session: SessionResponse): string {
  return menuOf(session)[0].to;
}

/**
 * Se a tela mostra os botões de alterar: o Gestor, e o Admin numa Empresa (que entra como MANAGER).
 * É só conforto, como o menu: o Consultor que chamasse a API direto levaria 403 (RN-01).
 */
export function canManage(session: SessionResponse | null | undefined): boolean {
  return session?.role === 'MANAGER';
}
