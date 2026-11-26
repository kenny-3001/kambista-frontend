export type Role = 'user' | 'admin'

/** The logged-in user, as the app uses it. */
export interface SessionUser {
  id: string
  name: string
  email: string
  role: Role
}

/** A user as the API returns it (field names of the statement). */
export interface UserDto {
  id: string
  nombre: string
  email: string
  rol: Role
}

export function toSessionUser(dto: UserDto): SessionUser {
  return { id: dto.id, name: dto.nombre, email: dto.email, role: dto.rol }
}
