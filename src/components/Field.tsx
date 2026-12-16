import { Description, FieldError, Input, Label, TextArea, TextField } from '@heroui/react';
import type { ApiError } from '../api/api';

interface FieldProps {
  label: string;
  /** O nome do campo na requisição: é por ele que o erro da API chega (`errors[].field`). */
  name: string;
  value: string;
  onChange: (value: string) => void;
  /** O erro da última chamada; o campo mostra só a mensagem que for dele. */
  error?: ApiError | null;
  /** Um erro conferido na própria tela, antes de chamar a API. */
  localError?: string;
  description?: string;
  type?: 'text' | 'email';
  multiline?: boolean;
  isRequired?: boolean;
  autoComplete?: string;
  className?: string;
  inputMode?: 'text' | 'numeric' | 'email';
}

/**
 * Um campo de formulário com a validação dupla: a tela ajuda (`localError`) e a API decide (o erro dela
 * no campo, pelo `name`). A mensagem da API aparece como veio, em português.
 */
export function Field({
  label,
  name,
  value,
  onChange,
  error,
  localError,
  description,
  type = 'text',
  multiline = false,
  isRequired = true,
  autoComplete = 'off',
  className,
  inputMode,
}: FieldProps) {
  const message = localError ?? error?.fieldError(name);
  return (
    <TextField
      fullWidth
      isRequired={isRequired}
      type={type}
      name={name}
      value={value}
      onChange={onChange}
      isInvalid={Boolean(message)}
      autoComplete={autoComplete}
      inputMode={inputMode}
    >
      <Label>{label}</Label>
      {multiline ? <TextArea rows={3} className={className} /> : <Input className={className} />}
      {message ? <FieldError>{message}</FieldError> : description && <Description>{description}</Description>}
    </TextField>
  );
}
