// As respostas da API usadas no plano 004, escritas a partir dos DTOs do repositório da API.
// Datas chegam em ISO 8601 e UTC (Instant); valores em reais chegam como número (BigDecimal).
// Se um DTO mudar lá, este arquivo muda junto, e o TypeScript aponta as telas que quebraram.

/** Um instante em ISO 8601, em UTC, como o Jackson escreve o `Instant`. */
export type IsoInstant = string;

/** Um erro de campo do `ProblemDetail` (`GlobalExceptionHandler.FieldViolation`). */
export interface FieldViolation {
  field: string;
  message: string;
}

/**
 * O corpo de todo erro da API (RFC 9457), com as propriedades que o `GlobalExceptionHandler` acrescenta:
 * `code`, para o front decidir, e `requestId`, para achar a requisição no log.
 */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  instance?: string;
  code?: string;
  requestId?: string;
  errors?: FieldViolation[];
}

// --- Entrar no sistema (/auth) ---

/** O Perfil numa Empresa, ou o Admin na Sessão "Plataforma" (`LoginRoles.PLATFORM_ADMIN`). */
export type TenantRole = 'MANAGER' | 'OPERATOR' | 'CONSULTANT';
export type SessionRole = TenantRole | 'PLATFORM_ADMIN';

/**
 * `POST /auth/login`: com uma opção só, a Sessão já aberta; com várias, a escolha, com o tíquete para o
 * `POST /auth/login/tenant`. O front distingue pelo campo `ticket` (AuthController da API).
 */
export type LoginResponse = TenantChoiceResponse | SessionResponse;

export function isTenantChoice(response: LoginResponse): response is TenantChoiceResponse {
  return 'ticket' in response;
}

/** A escolha da Empresa, com o tíquete de login (`TenantChoiceResponse`). */
export interface TenantChoiceResponse {
  ticket: string;
  expiresAt: IsoInstant;
  /** Só o Admin da plataforma pode entrar na Sessão "Plataforma". */
  platform: boolean;
  tenants: TenantOption[];
}

export interface TenantOption {
  slug: string;
  name: string;
}

/**
 * `POST /auth/login/tenant` e `GET /auth/me` (`SessionResponse`). Os campos que a API omite quando
 * vazios (`@JsonInclude(NON_NULL)`) são opcionais aqui.
 */
export interface SessionResponse {
  userId: string;
  email: string;
  /** Some se o banco da Empresa estiver fora do ar no `/auth/me` (T1.1): mostre o e-mail. */
  name?: string;
  role: SessionRole;
  /** O Admin da plataforma (ADR 0014). Numa Empresa, o role dele é MANAGER; a barra mostra "Admin". */
  platformAdmin: boolean;
  /** O slug da Empresa; ausente na Sessão "Plataforma". */
  tenant?: string;
  tenantName?: string;
  expiresAt: IsoInstant;
}

export interface MessageResponse {
  message: string;
}

// --- Plataforma (/platform) ---

export type TenantStatus = 'PROVISIONING' | 'ACTIVE' | 'SUSPENDED' | 'FAILED';

export interface TenantResponse {
  id: string;
  slug: string;
  name: string;
  cnpj: string;
  status: TenantStatus;
  createdAt: IsoInstant;
  updatedAt: IsoInstant;
}

export interface TenantDetailResponse extends TenantResponse {
  statusHistory: StatusChange[];
}

export interface StatusChange {
  from: TenantStatus | null;
  to: TenantStatus;
  reason: string | null;
  changedAt: IsoInstant;
  changedBy: string | null;
}

/** O `PagedModel` do Spring Data: o conteúdo e os dados da página. */
export interface Paged<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

/** `POST /platform/tenants/{id}/managers` e `POST /users` (`RegisteredUserResponse`). */
export interface RegisteredUserResponse {
  id: string;
  name: string;
  email: string;
  role: TenantRole;
  /** `false` para o Consultor que já existia e só ganhou o Vínculo: ele entra com a senha que já tem. */
  invited: boolean;
}

// --- A Empresa (/units, /users, /stays) ---

/** As Vagas configuradas de uma Unidade, por tipo (plano 005 da API, T3.2). */
export interface Capacity {
  car: number;
  motorcycle: number;
}

export interface UnitResponse {
  id: number;
  name: string;
  address: string;
  city: string;
  state: string;
  capacity: Capacity;
  /** A Política de lotação: com a Unidade lotada, o Check-in passa (true) ou é recusado (false). */
  overCapacityAllowed: boolean;
  createdAt: IsoInstant;
  updatedAt: IsoInstant;
}

/** O corpo do POST /units e do PUT /units/{id}. */
export interface UnitRequest {
  name: string;
  address: string;
  city: string;
  state: string;
  capacity: Capacity;
  overCapacityAllowed: boolean;
}

/** As Vagas de um tipo: `available` nunca é negativo; acima da Capacidade, o excedente está em `occupancy`. */
export interface Spots {
  capacity: number;
  occupancy: number;
  available: number;
}

/** Uma linha do GET /units/occupancy (plano 005 da API, T3.4). */
export interface UnitOccupancyResponse {
  id: number;
  name: string;
  address: string;
  overCapacityAllowed: boolean;
  car: Spots;
  motorcycle: Spots;
}

export interface Rates {
  toleranceMinutes: number;
  firstHourPrice: number;
  fractionMinutes: number;
  fractionPrice: number;
  dailyCap: number;
}

export interface PriceTableResponse {
  id: number;
  unitId: number;
  validFrom: IsoInstant;
  car: Rates;
  motorcycle: Rates;
}

export interface TeamMemberResponse {
  id: string;
  name: string;
  email: string;
  role: TenantRole;
  /** `false`: o Vínculo foi revogado. */
  active: boolean;
  /** O Admin da plataforma, marcado na lista; o Gestor não o revoga. */
  platformAdmin: boolean;
  invitationPending: boolean;
  /** As Unidades do Operador; vazia para os outros Perfis. */
  unitIds: number[];
  lastLoginAt: IsoInstant | null;
}

export interface UnitAssignmentResponse {
  unitIds: number[];
}

export type VehicleType = 'CAR' | 'MOTORCYCLE';

export interface StayResponse {
  id: number;
  unitId: number;
  priceTableVersionId: number;
  licensePlate: string;
  brand: string;
  model: string;
  vehicleType: VehicleType;
  checkInAt: IsoInstant;
  checkOutAt: IsoInstant | null;
  /** O valor cobrado; nulo enquanto a Estadia está aberta. */
  amount: number | null;
  checkInBy: string | null;
  checkOutBy: string | null;
}

// --- Catálogo de veículos (/vehicle-catalog) ---

export interface VehicleCatalogResponse {
  brands: Brand[];
}

export interface Brand {
  name: string;
  models: Model[];
}

export interface Model {
  name: string;
  type: VehicleType;
}
