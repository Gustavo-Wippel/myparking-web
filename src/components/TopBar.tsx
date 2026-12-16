import { Button, Chip } from '@heroui/react';
import { NavLink } from 'react-router';
import { menuOf, roleLabel, useSession } from '../auth/session';
import type { SessionResponse } from '../api/types';
import { Logo } from './Logo';

/** A barra de cima: o menu do Perfil, quem está logado, onde e o Sair. */
export function TopBar({ session }: { session: SessionResponse }) {
  const { logout } = useSession();
  return (
    <header className="border-b border-(--border) bg-(--surface)">
      <div className="mx-auto flex min-h-16 max-w-[1120px] flex-wrap items-center gap-x-8 gap-y-3 px-6 py-2">
        <Logo size={28} />
        <nav aria-label="Menu" className="flex flex-auto gap-1">
          {menuOf(session).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm no-underline ${
                  isActive ? 'bg-(--default) font-semibold text-(--foreground)' : 'text-(--muted)'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-end leading-tight">
            {/* Sem o nome (o banco da Empresa fora do ar no /auth/me, T1.1), mostra o e-mail. */}
            <span className="text-sm font-semibold">{session.name ?? session.email}</span>
            <span className="text-xs text-(--muted)">{where(session)}</span>
          </div>
          <Chip size="sm" variant="soft" color="accent">
            <Chip.Label>{roleLabel(session)}</Chip.Label>
          </Chip>
          <Button size="sm" variant="tertiary" onPress={logout}>
            Sair
          </Button>
        </div>
      </div>
    </header>
  );
}

function where(session: SessionResponse): string {
  if (!session.tenant) {
    return 'Plataforma';
  }
  const name = session.tenantName ?? session.tenant;
  return session.platformAdmin ? `em ${name}` : name;
}
