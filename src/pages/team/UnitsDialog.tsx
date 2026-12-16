import { Checkbox, CheckboxGroup, Label } from '@heroui/react';
import { useEffect, useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { TeamMemberResponse, UnitAssignmentResponse, UnitResponse } from '../../api/types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { FormDialog } from '../../components/FormDialog';

interface UnitsDialogProps {
  /** O Operador; `null` com o modal fechado. */
  member: TeamMemberResponse | null;
  units: UnitResponse[];
  onClose: () => void;
  onSaved: (member: TeamMemberResponse, unitIds: number[]) => void;
}

/**
 * As Unidades de um Operador (RN-15 da análise 003). O `PUT /users/{id}/units` troca o conjunto inteiro, e a
 * próxima requisição dele já alcança só as marcadas, sem novo login. Uma Unidade fora da lista responde
 * para ele como se não existisse (404).
 */
export function UnitsDialog({ member, units, onClose, onSaved }: UnitsDialogProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    setSelected(member ? member.unitIds.map(String) : []);
    setError(null);
  }, [member]);

  async function submit() {
    if (!member) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      const saved = (await api.put<UnitAssignmentResponse>(`/users/${member.id}/units`, { unitIds: selected.map(Number) })).data;
      onSaved(member, saved.unitIds);
      onClose();
    } catch (failure) {
      // Por exemplo, 409 "Unidades só para Operador", se o Perfil mudou em outra aba: a tela mostra o que a API disse.
      setError(toApiError(failure));
    } finally {
      setSending(false);
    }
  }

  return (
    <FormDialog
      open={member !== null}
      onClose={onClose}
      title={`Unidades de ${member?.name ?? ''}`}
      subtitle="Operador"
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      sending={sending}
      onSubmit={submit}
    >
      <p className="m-0">O Operador só vê e atende as Unidades marcadas. Uma Unidade fora da lista responde como se não existisse.</p>
      <ErrorMessage error={error} />
      {units.length === 0 ? (
        <p className="m-0 text-sm text-(--muted)">A Empresa ainda não tem Unidades.</p>
      ) : (
        <CheckboxGroup name="units" value={selected} onChange={setSelected}>
          <Label>Unidades</Label>
          {units.map((unit) => (
            <Checkbox key={unit.id} value={String(unit.id)}>
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                {unit.name}
              </Checkbox.Content>
            </Checkbox>
          ))}
        </CheckboxGroup>
      )}
    </FormDialog>
  );
}
