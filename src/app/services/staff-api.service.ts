import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { Json, bool, listOf, str } from '../api/loose';

/** Roles an admin can give. The server decides what each one allows. */
export const STAFF_ROLES = ['Admin', 'Staff', 'Viewer'] as const;

export interface StaffMember {
  id: string;
  email: string;
  name: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  phone: string;
  office: string;
  position: string;
  role: string;
  approved: boolean;
}

/** The spec does not describe this response, so names are read loosely; fix the keys here if the API differs. */
export function mapStaff(o: Json): StaffMember {
  const firstName = str(o, 'firstName');
  const lastName = str(o, 'lastName');
  const roles = o['roles'];
  return {
    id: str(o, 'id', 'userId'),
    email: str(o, 'email', 'userName'),
    firstName, middleName: str(o, 'middleName'), lastName, suffix: str(o, 'suffix'),
    name: [firstName, lastName].filter(Boolean).join(' ') || str(o, 'fullName', 'name', 'email'),
    phone: str(o, 'phoneNumber', 'phone'),
    office: str(o, 'office'),
    position: str(o, 'position', 'requestedPosition'),
    role: str(o, 'role', 'assignedRole') || (Array.isArray(roles) && roles[0] ? String(roles[0]) : ''),
    approved: bool(o, 'isPositionApproved', 'approved') ?? false
  };
}

/** Staff approval and role changes (Auth + RoleEdit). Admin only; the server must enforce that too. */
@Injectable({ providedIn: 'root' })
export class StaffApiService {
  private readonly api = inject(ApiClient);

  list(): Observable<StaffMember[]> {
    return this.api.get<unknown>('/api/Auth/GetStaffForApproval').pipe(map((b) => listOf(b, 'staff', 'users').map(mapStaff)));
  }
  approve(m: StaffMember, role: string): Observable<void> {
    return this.api.postText('/api/Auth/approve-staff-position', { targetEmail: m.email, assignedRole: role }).pipe(map(() => undefined));
  }
  changeRole(m: StaffMember, role: string): Observable<void> {
    return this.api
      .postText('/api/RoleEdit/EditStaffRole', {
        id: m.id, firstName: m.firstName, middleName: m.middleName || null, lastName: m.lastName, suffix: m.suffix || null,
        email: m.email, role, phoneNumber: m.phone || null, office: m.office || null, assign: true
      })
      .pipe(map(() => undefined));
  }
}
