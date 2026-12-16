import { Description, Label, Radio, RadioGroup } from '@heroui/react';
import { useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { RegisteredUserResponse } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Field } from '../../components/Field';
import { FormDialog } from '../../components/FormDialog';

type NewRole = 'OPERATOR' | 'CONSULTANT';

interface MemberFormProps {
  open: boolean;
  onClose: () => void;
  onRegistered: (member: RegisteredUserResponse) => void;
}

/**
 * Cadastrar na Equipe (RF-08 da análise 003): um Operador ou um Consultor. A pessoa nova recebe o Convite;
 * o Consultor que já tem conta só ganha o Vínculo, e a resposta diz qual dos dois aconteceu (`invited`).
 */
export function MemberForm({ open, onClose, onRegistered }: MemberFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<NewRole>('OPERATOR');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  function close() {
    setName('');
    setEmail('');
    setRole('OPERATOR');
    setError(null);
    onClose();
  }

  async function submit() {
    setSending(true);
    setError(null);
    try {
      const member = (await api.post<RegisteredUserResponse>('/users', { name: name.trim(), email: email.trim(), role })).data;
      onRegistered(member);
      close();
    } catch (failure) {
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  return (
    <FormDialog
      open={open}
      onClose={close}
      title="Cadastrar na Equipe"
      submitLabel="Enviar Convite"
      pendingLabel="Enviando…"
      sending={sending}
      canSubmit={name.trim().length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
      onSubmit={submit}
    >
      <p className="m-0">A pessoa recebe um Convite por e-mail e define a própria senha. O Convite vale por 24 horas e pode ser reenviado.</p>
      {(error?.fieldErrors.length ?? 0) === 0 && <ErrorMessage error={error} />}
      <Field label="Nome" name="name" value={name} onChange={setName} error={error} />
      <Field label="E-mail" name="email" type="email" value={email} onChange={setEmail} error={error} />
      <RadioGroup name="role" value={role} onChange={(value) => setRole(value as NewRole)}>
        <Label>Perfil</Label>
        <Radio value="OPERATOR">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            Operador
          </Radio.Content>
          <Description>Faz Check-in e Checkout nas Unidades atribuídas a ele.</Description>
        </Radio>
        <Radio value="CONSULTANT">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            Consultor
          </Radio.Content>
          <Description>Vê todas as Unidades, somente leitura. Pode atender mais de uma Empresa.</Description>
        </Radio>
      </RadioGroup>
    </FormDialog>
  );
}
