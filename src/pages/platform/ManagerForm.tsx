import { useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { RegisteredUserResponse, TenantResponse } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Field } from '../../components/Field';
import { FormDialog } from '../../components/FormDialog';

interface ManagerFormProps {
  /** A Empresa que recebe o Gestor; `null` com o modal fechado. */
  tenant: TenantResponse | null;
  onClose: () => void;
  onRegistered: (manager: RegisteredUserResponse) => void;
}

/**
 * Cadastrar o Gestor de uma Empresa (RF-07 da análise 003): nome e e-mail. A API manda o Convite por e-mail,
 * e o Gestor define a própria senha pelo link. Um e-mail já usado responde `500` sem dizer por quê
 * (ADR 0015): a tela mostra a mensagem e o código, e quem apresenta acha o motivo no log.
 */
export function ManagerForm({ tenant, onClose, onRegistered }: ManagerFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  function close() {
    setName('');
    setEmail('');
    setError(null);
    onClose();
  }

  async function submit() {
    if (!tenant) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      const manager = (
        await api.post<RegisteredUserResponse>(`/platform/tenants/${tenant.id}/managers`, {
          name: name.trim(),
          email: email.trim(),
        })
      ).data;
      onRegistered(manager);
      close();
    } catch (failure) {
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  return (
    <FormDialog
      open={tenant !== null}
      onClose={close}
      title="Cadastrar Gestor"
      subtitle={tenant?.name}
      submitLabel="Enviar Convite"
      pendingLabel="Enviando…"
      sending={sending}
      canSubmit={name.trim().length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
      onSubmit={submit}
    >
      <p className="m-0">O Gestor recebe um Convite por e-mail e define a própria senha. O Convite vale por 24 horas.</p>
      {(error?.fieldErrors.length ?? 0) === 0 && <ErrorMessage error={error} />}
      <Field label="Nome" name="name" value={name} onChange={setName} error={error} />
      <Field label="E-mail" name="email" type="email" value={email} onChange={setEmail} error={error} />
    </FormDialog>
  );
}
