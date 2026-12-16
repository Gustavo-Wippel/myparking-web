import { Alert, Button, Chip, Label, ListBox, SearchField, Select, Spinner } from '@heroui/react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, toApiError, type ApiError } from '../../api/api';
import type { RegisteredUserResponse, TeamMemberResponse, TenantRole, UnitResponse } from '../../api/types';
import { homeOf, useSession } from '../../auth/session';
import { ErrorMessage } from '../../components/ErrorMessage';
import { FormDialog } from '../../components/FormDialog';
import { formatDateTime } from '../../utils/format';
import { normalize } from '../../utils/text';
import { MemberForm } from './MemberForm';
import { UnitsDialog } from './UnitsDialog';

const ROLE_LABEL: Record<TenantRole, string> = { MANAGER: 'Gestor', OPERATOR: 'Operador', CONSULTANT: 'Consultor' };

/**
 * Equipe (RF-05): quem tem ou teve Vínculo com a Empresa. A tela mostra o que a API diz, e as regras ficam
 * na API: um Perfil que não pode mudar volta como 409, e a tela mostra a mensagem e o código na linha.
 * Os botões só somem onde o design manda (o Admin da plataforma, os desligados e, para o Gestor, os outros
 * Gestores), para não oferecer o que a API sempre recusaria.
 */
export function TeamPage() {
  const { session } = useSession();
  const actorIsAdmin = session?.platformAdmin ?? false;
  const [members, setMembers] = useState<TeamMemberResponse[] | null>(null);
  const [units, setUnits] = useState<UnitResponse[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [unitsOf, setUnitsOf] = useState<TeamMemberResponse | null>(null);
  const [revoking, setRevoking] = useState<TeamMemberResponse | null>(null);
  const [revokeError, setRevokeError] = useState<ApiError | null>(null);
  const [sendingRevoke, setSendingRevoke] = useState(false);
  // Os erros de uma linha (mudar o Perfil, reenviar o Convite), pelo id da pessoa.
  const [rowErrors, setRowErrors] = useState<Record<string, ApiError>>({});
  const [resent, setResent] = useState<Record<string, boolean>>({});

  const load = useCallback(() => {
    api
      .get<TeamMemberResponse[]>('/users')
      .then((response) => setMembers(response.data))
      .catch((failure: unknown) => setError(toApiError(failure)));
  }, []);

  useEffect(() => {
    load();
    api
      .get<UnitResponse[]>('/units')
      .then((response) => setUnits(response.data))
      .catch((failure: unknown) => setError(toApiError(failure)));
  }, [load]);

  function replace(member: TeamMemberResponse) {
    setMembers((current) => (current ?? []).map((m) => (m.id === member.id ? member : m)));
  }

  function rowError(id: string, failure: ApiError | null) {
    setRowErrors((current) => {
      const next = { ...current };
      if (failure) next[id] = failure;
      else delete next[id];
      return next;
    });
  }

  async function changeRole(member: TeamMemberResponse, role: TenantRole) {
    if (role === member.role) {
      return;
    }
    rowError(member.id, null);
    try {
      replace((await api.put<TeamMemberResponse>(`/users/${member.id}/role`, { role })).data);
      setNotice(`${member.name} agora é ${ROLE_LABEL[role]}. As Sessões dele nesta Empresa foram encerradas.`);
    } catch (failure) {
      rowError(member.id, toApiError(failure));
    }
  }

  async function resend(member: TeamMemberResponse) {
    rowError(member.id, null);
    try {
      await api.post(`/users/${member.id}/invitation`);
      setResent((current) => ({ ...current, [member.id]: true }));
    } catch (failure) {
      rowError(member.id, toApiError(failure));
    }
  }

  async function revoke() {
    if (!revoking) {
      return;
    }
    setSendingRevoke(true);
    setRevokeError(null);
    try {
      await api.delete(`/users/${revoking.id}/membership`);
      setNotice(`O Vínculo de ${revoking.name} foi revogado.`);
      setRevoking(null);
      load();
    } catch (failure) {
      setRevokeError(toApiError(failure));
    } finally {
      setSendingRevoke(false);
    }
  }

  function registered(member: RegisteredUserResponse) {
    setNotice(
      member.invited
        ? `Convite enviado para ${member.email}.`
        : `${member.name} já tinha conta e agora tem Vínculo com esta Empresa. Ele entra com a senha que já tem.`,
    );
    load();
  }

  const unitName = (id: number) => units.find((unit) => unit.id === id)?.name ?? `Unidade ${id}`;
  const unitsText = (member: TeamMemberResponse) => {
    if (!member.active) return '—';
    if (member.role === 'MANAGER') return 'Todas';
    if (member.role === 'CONSULTANT') return 'Todas (leitura)';
    return member.unitIds.length > 0 ? member.unitIds.map(unitName).join(', ') : '— (atribua as Unidades)';
  };
  const roleOptions: TenantRole[] = actorIsAdmin ? ['MANAGER', 'OPERATOR', 'CONSULTANT'] : ['OPERATOR', 'CONSULTANT'];

  const term = normalize(query.trim());
  const rows = (members ?? []).filter(
    (m) => !term || normalize(`${m.name} ${m.email} ${ROLE_LABEL[m.role]}`).includes(term),
  );

  // Quem não é Gestor (o Operador que digitou /equipe) recebe 403 da API: a tela mostra a mensagem e o código,
  // e a pessoa continua logada (RN-07). O menu escondido era só conforto; quem recusa é a API.
  if (error?.status === 403) {
    return (
      <>
        <ErrorMessage error={error} />
        <Link className="button button--secondary self-start" to={homeOf(session!)}>
          Voltar para o início
        </Link>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-2xl font-semibold">Equipe</h1>
          <p className="m-0 text-sm text-(--muted)">
            Quem tem ou teve Vínculo com {session?.tenantName ?? 'a Empresa'}. O Operador só alcança as Unidades atribuídas a ele.
          </p>
        </div>
        <Button variant="primary" onPress={() => setRegistering(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Cadastrar na Equipe
        </Button>
      </div>

      <div role="search">
        <SearchField fullWidth aria-label="Buscar na Equipe" value={query} onChange={setQuery} className="max-w-[420px]">
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Nome, e-mail ou Perfil" />
            <SearchField.ClearButton aria-label="Limpar a busca" />
          </SearchField.Group>
        </SearchField>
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
          <table className="table__content w-full border-separate border-spacing-0" aria-label="Equipe">
            <thead className="table__header">
              <tr className="table__row">
                <th className="table__column w-[27%]" scope="col">Pessoa</th>
                <th className="table__column w-[15%]" scope="col">Perfil</th>
                <th className="table__column w-[20%]" scope="col">Unidades</th>
                <th className="table__column w-[13%]" scope="col">Último acesso</th>
                <th className="table__column w-[25%] text-right" scope="col">Ações</th>
              </tr>
            </thead>
            <tbody className="table__body">
              {rows.map((member) => {
                // Como o TeamService.checkMayManage: ninguém mexe no Admin, e só o Admin mexe num Gestor.
                const managed = member.active && !member.platformAdmin && (actorIsAdmin || member.role !== 'MANAGER');
                const failure = rowErrors[member.id];
                return (
                  <tr className={`table__row align-top ${member.active ? '' : 'opacity-60'}`} key={member.id}>
                    <th className="table__cell text-left" scope="row">
                      <div className="flex flex-col gap-1 leading-tight">
                        <span className="font-semibold">{member.name}</span>
                        <span className="text-xs font-normal text-(--muted)">{member.email}</span>
                        {member.platformAdmin && <Mark color="accent" text="Admin da plataforma" />}
                        {member.active && member.invitationPending && <Mark color="warning" text="Convite pendente" />}
                        {!member.active && <Mark color="default" text="Desligado" />}
                      </div>
                    </th>
                    <td className="table__cell">
                      {managed ? (
                        <Select
                          aria-label={`Mudar o Perfil de ${member.name}`}
                          value={member.role}
                          onChange={(value) => value && changeRole(member, value as TenantRole)}
                          className="min-w-[120px]"
                        >
                          <Label className="sr-only">Perfil</Label>
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              {roleOptions.map((role) => (
                                <ListBox.Item key={role} id={role} textValue={ROLE_LABEL[role]}>
                                  {ROLE_LABEL[role]}
                                  <ListBox.ItemIndicator />
                                </ListBox.Item>
                              ))}
                            </ListBox>
                          </Select.Popover>
                        </Select>
                      ) : (
                        <span>{ROLE_LABEL[member.role]}</span>
                      )}
                      {failure && (
                        <span role="alert" className="mt-1 block text-xs text-(--danger)">
                          {failure.message}
                          {failure.requestId && <span className="block font-mono">Código: {failure.requestId}</span>}
                        </span>
                      )}
                    </td>
                    <td className="table__cell text-[13px]">{unitsText(member)}</td>
                    <td className="table__cell text-[13px]">{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : '—'}</td>
                    <td className="table__cell text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {managed && member.role === 'OPERATOR' && (
                          <Button size="sm" variant="secondary" onPress={() => setUnitsOf(member)}>
                            Unidades
                          </Button>
                        )}
                        {managed && member.invitationPending && (
                          <Button size="sm" variant="secondary" isDisabled={resent[member.id]} onPress={() => resend(member)}>
                            {resent[member.id] ? 'Convite reenviado' : 'Reenviar Convite'}
                          </Button>
                        )}
                        {managed ? (
                          <Button
                            size="sm"
                            variant="danger-soft"
                            onPress={() => {
                              setRevokeError(null);
                              setRevoking(member);
                            }}
                          >
                            Revogar
                          </Button>
                        ) : (
                          <span className="text-xs text-(--muted)">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {members === null && !error && (
          <div className="flex justify-center p-10">
            <Spinner aria-label="Carregando" />
          </div>
        )}
        {members !== null && rows.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-(--muted)">Ninguém encontrado para essa busca. Confira o nome ou o e-mail.</div>
        )}
      </div>

      <MemberForm open={registering} onClose={() => setRegistering(false)} onRegistered={registered} />
      <UnitsDialog
        member={unitsOf}
        units={units}
        onClose={() => setUnitsOf(null)}
        onSaved={(member, unitIds) => {
          replace({ ...member, unitIds });
          setNotice(`As Unidades de ${member.name} foram atualizadas.`);
        }}
      />
      <FormDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        danger
        title={`Revogar o Vínculo de ${revoking?.name ?? ''}?`}
        submitLabel="Revogar"
        pendingLabel="Revogando…"
        sending={sendingRevoke}
        onSubmit={revoke}
      >
        <p className="m-0">
          As Sessões dele nesta Empresa terminam na hora, e ele perde o acesso a {session?.tenantName ?? 'esta Empresa'}.
        </p>
        <p className="m-0">Ele continua na Equipe como "Desligado", e as Estadias que ele registrou continuam com o nome dele.</p>
        <ErrorMessage error={revokeError} />
      </FormDialog>
    </>
  );
}

function Mark({ color, text }: { color: 'accent' | 'warning' | 'default'; text: string }) {
  return (
    <Chip size="sm" variant="soft" color={color} className="self-start">
      <Chip.Label>{text}</Chip.Label>
    </Chip>
  );
}
