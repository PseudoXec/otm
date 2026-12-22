import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { OTM, OtmPaged, otmQuery, toPaginated } from '../api/otm';
import { Paginated, PageQuery } from '../models/api.models';

/** One row of GET /api/Otm/audit-logs. */
export interface AuditLog {
  id: string;
  /** Local (Philippine) time as the server wrote it. */
  time: string;
  correlationId: string;
  userId: string;
  userName: string;
  userRoles: string;
  ipAddress: string;
  userAgent: string;
  httpMethod: string;
  requestPath: string;
  module: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  oldValues: string;
  newValues: string;
  outcome: string;
  failureReason: string;
}

interface AuditDto {
  id: number; timestampUtc: string; timestampPht: string; correlationId: string; userId: string; userName: string;
  userRoles: string | null; ipAddress: string | null; userAgent: string | null; httpMethod: string; requestPath: string;
  module: string; action: string; entityType: string; entityId: string; summary: string;
  oldValuesJson: string | null; newValuesJson: string | null; outcome: string; failureReason: string | null;
}

const mapLog = (d: AuditDto): AuditLog => ({
  id: String(d.id), time: d.timestampPht || d.timestampUtc, correlationId: d.correlationId, userId: d.userId, userName: d.userName,
  userRoles: d.userRoles ?? '', ipAddress: d.ipAddress ?? '', userAgent: d.userAgent ?? '', httpMethod: d.httpMethod,
  requestPath: d.requestPath, module: d.module, action: d.action, entityType: d.entityType, entityId: d.entityId,
  summary: d.summary, oldValues: d.oldValuesJson ?? '', newValues: d.newValuesJson ?? '', outcome: d.outcome,
  failureReason: d.failureReason ?? ''
});

/**
 * The record type names the server writes into the audit log. These are the expected names; if a
 * record's History comes back empty, check the "Record" column in the Audit Log and fix the name here.
 */
export const AUDIT_ENTITY = {
  driver: 'Driver',
  vehicle: 'Vehicle',
  travelOrder: 'TravelOrder',
  fuelOrder: 'FuelPurchaseOrder',
  event: 'MunicipalEvent',
  applicant: 'MeapApplicant',
  scholar: 'MeapScholar'
} as const;

/** What a screen passes to <app-record-history> to show one record's trail. */
export interface HistoryTarget {
  type: string;
  id: string;
  title: string;
}

/** Read-only: the audit trail the server keeps of every change. */
@Injectable({ providedIn: 'root' })
export class AuditLogApiService {
  private readonly api = inject(ApiClient);

  /** Every entry for one record, newest first as the server sends it. */
  forEntity(type: string, id: string): Observable<AuditLog[]> {
    return this.api
      .get<AuditDto[]>(`${OTM}/audit-logs/entity/${encodeURIComponent(type)}/${encodeURIComponent(id)}`)
      .pipe(map((rows) => (rows ?? []).map(mapLog)));
  }

  list(q: PageQuery): Observable<Paginated<AuditLog>> {
    const f = q.filters ?? {};
    return this.api
      .get<OtmPaged<AuditDto>>(`${OTM}/audit-logs`, otmQuery(q, {
        Module: f['module'] as string, Action: f['action'] as string, Outcome: f['outcome'] as string,
        UserId: f['userId'] as string, FromDate: f['from'] as string, ToDate: f['to'] as string
      }))
      .pipe(map((r) => toPaginated(r, mapLog)));
  }
}
