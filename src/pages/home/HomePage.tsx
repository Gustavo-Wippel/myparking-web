import { Button, Card, Chip, Spinner } from '@heroui/react';
import { useCallback, useEffect, useState } from 'react';
import { api, toApiError, type ApiError } from '../../api/api';
import type { Spots, UnitOccupancyResponse } from '../../api/types';
import { useSession } from '../../auth/session';
import { ErrorMessage } from '../../components/ErrorMessage';

/**
 * Início (plano 004, T8.2; decisão F8a): as Vagas livres de cada Unidade ao alcance, pelo
 * `GET /units/occupancy` (plano 005 da API, T3.4). O Operador recebe só as Unidades dele: quem filtra é a API.
 *
 * A tela não calcula nada: a API manda `available` pronto e nunca negativo (RN-06 da análise 005). Ela também
 * não se atualiza sozinha: o botão "Atualizar" pede de novo, e o número vale para o momento da leitura.
 */
export function HomePage() {
  const { session } = useSession();
  const [units, setUnits] = useState<UnitOccupancyResponse[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get<UnitOccupancyResponse[]>('/units/occupancy')
      .then((response) => setUnits(response.data))
      .catch((failure: unknown) => setError(toApiError(failure)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-2xl font-semibold">Início</h1>
          <p className="m-0 text-sm text-(--muted)">
            As Vagas livres agora {session?.tenantName ? `nas Unidades de ${session.tenantName}` : 'em cada Unidade'}.
          </p>
        </div>
        <Button variant="secondary" onPress={load} isPending={loading}>
          {loading ? <Spinner size="sm" color="current" /> : null}
          Atualizar
        </Button>
      </div>

      <ErrorMessage error={error} />

      {units === null && !error && (
        <div className="flex justify-center p-10">
          <Spinner aria-label="Carregando" />
        </div>
      )}
      {units !== null && units.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-(--muted)">
          <span className="font-semibold text-(--foreground)">Nenhuma Unidade por aqui</span>
          <span>
            {session?.role === 'OPERATOR'
              ? 'Nenhuma Unidade foi atribuída a você. Fale com o Gestor.'
              : 'Quando o Gestor criar uma Unidade, as Vagas dela aparecem aqui.'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {units?.map((unit) => (
          <Card key={unit.id} aria-label={`Vagas de ${unit.name}`} role="region">
            <Card.Header className="flex flex-col items-start gap-1">
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <h2 className="m-0 text-lg font-semibold">{unit.name}</h2>
                {unit.overCapacityAllowed && (
                  <Chip size="sm" variant="soft">
                    <Chip.Label>Aceita acima da Capacidade</Chip.Label>
                  </Chip>
                )}
              </div>
              <span className="text-sm text-(--muted)">{unit.address}</span>
            </Card.Header>
            <Card.Content className="grid grid-cols-2 gap-4 py-4">
              <SpotsView label="Carros" spots={unit.car} />
              <SpotsView label="Motos" spots={unit.motorcycle} />
            </Card.Content>
          </Card>
        ))}
      </div>
    </>
  );
}

/**
 * As Vagas de um tipo (decisão F8b): as livres primeiro, em destaque; a Ocupação e o excedente embaixo, menores.
 * Capacidade 0 e ninguém dentro: a Unidade não recebe esse tipo, e "0 livres" em vermelho seria um alarme falso.
 */
function SpotsView({ label, spots }: { label: string; spots: Spots }) {
  const notServed = spots.capacity === 0 && spots.occupancy === 0;
  const full = spots.available === 0 && !notServed;
  const above = spots.occupancy - spots.capacity;
  return (
    <div className="flex flex-col gap-1" aria-label={label} role="group">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold">{label}</span>
        {full && (
          <Chip size="sm" variant="soft" color="danger">
            <Chip.Label>Lotada</Chip.Label>
          </Chip>
        )}
      </div>
      {notServed ? (
        <span className="text-sm text-(--muted)">Não recebe {label.toLowerCase()}</span>
      ) : (
        <>
          <span className={`text-3xl font-semibold ${full ? 'text-(--danger)' : ''}`}>
            {spots.available} {spots.available === 1 ? 'livre' : 'livres'}
          </span>
          <span className="text-sm text-(--muted)">
            {spots.occupancy} de {spots.capacity} ocupadas{above > 0 ? ` · ${above} acima` : ''}
          </span>
        </>
      )}
    </div>
  );
}
