import type { ManifestRoute } from './manifest.ts';

/** Main PHP entity of each resource. */
export const ENTITY_BY_RESOURCE: Record<string, string> = {
  AgendaEvents: 'ActionComm',
  BankAccounts: 'Account',
  Boms: 'BOM',
  Categories: 'Categorie',
  Contacts: 'Contact',
  Contracts: 'Contrat',
  Donations: 'Don',
  EmailTemplates: 'CEmailTemplate',
  EventAttendees: 'ConferenceOrBoothAttendee',
  ExpenseReports: 'ExpenseReport',
  Holidays: 'Holiday',
  Interventions: 'Fichinter',
  Invoices: 'Facture',
  KnowledgeManagement: 'KnowledgeRecord',
  Mailings: 'Mailing',
  Members: 'Adherent',
  MembersTypes: 'AdherentType',
  Mos: 'Mo',
  MultiCurrencies: 'MultiCurrency',
  ObjectLinks: 'ObjectLink',
  Orders: 'Commande',
  Paiements: 'Paiement',
  Partnerships: 'Partnership',
  Productlots: 'Productlot',
  Products: 'Product',
  Projects: 'Project',
  Proposals: 'Propal',
  Receptions: 'Reception',
  Salaries: 'Salary',
  Shipments: 'Expedition',
  StockMovements: 'MouvementStock',
  Subscriptions: 'Subscription',
  SupplierInvoices: 'FactureFournisseur',
  SupplierOrders: 'CommandeFournisseur',
  SupplierProposals: 'SupplierProposal',
  Tasks: 'Task',
  Thirdparties: 'Societe',
  Tickets: 'Ticket',
  Users: 'User',
  Warehouses: 'Entrepot',
  Webhook: 'Target',
  Workstations: 'Workstation',
  Zapier: 'Hook',
};

const RETURN_OVERRIDES: Record<string, string> = {
  // Writes a file on the server and answers with an empty body.
  'Accountancy.exportData': 'void',
  'Login.index': 'LoginResponse',
  'Login.loginUnsecured': 'LoginResponse',
  'Status.index': 'StatusResponse',
  // Answer `false` with status 200 when the update fails.
  'AgendaEvents.put': 'ActionComm | false',
  'Productlots.put': 'Productlot | false',
  'SupplierInvoices.put': 'FactureFournisseur | false',
  'SupplierOrders.put': 'CommandeFournisseur | false',
  // Documented as int, but these pass the string of the database driver through.
  'BankAccounts.updateLine': 'number | string',
  'Tickets.postNewMessage': 'number | string',
  'Invoices.getTemplateInvoice': 'FactureRec',
  'Invoices.indexTemplateInvoices': 'FactureRec[]',
  'Orders.getLine': 'OrderLine',
  'Projects.getLines': 'Task[]',
  'Recruitments.getCandidature': 'RecruitmentCandidature',
  'Recruitments.putCandidature': 'RecruitmentCandidature',
  'Recruitments.indexCandidature': 'RecruitmentCandidature[]',
  'Recruitments.getJobPosition': 'RecruitmentJobPosition',
  'Recruitments.putJobPosition': 'RecruitmentJobPosition',
  'Recruitments.indexJobPosition': 'RecruitmentJobPosition[]',
  'Thirdparties.getSocieteByAccounts': 'Societe',
  'Users.getInfo': 'User',
  'Users.getGroups': 'UserGroup[]',
  'Users.infoGroups': 'UserGroup',
  'Users.listGroups': 'UserGroup[]',
  'Users.putGroups': 'UserGroup',
};

/** Methods that answer with the entity of their resource. */
const ENTITY_METHOD =
  /^((get|put)([bB]y\w+)?|validate|close|reopen|approve|cancel|deny|refuse|settodraft|setToDraft|settopaid|settounpaid|setinvoiced)$/;

const OBJECT_TYPES = new Set(['Luracast\\Restler\\Data\\Obj', 'object', 'Object', 'array']);
const NUMBER = /^(int|integer|float|double)(<.*>)?$/;

/** Splits a union at top level only: `array<int|string,X>|null` has two parts. */
export function unionParts(phpType: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const char of phpType.replace(/^\?(.+)$/, '$1|null')) {
    if ('<{('.includes(char)) depth++;
    if ('>})'.includes(char)) depth--;
    if (char === '|' && depth === 0) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts;
}

const union = (types: string[]): string => {
  const flat = new Set(types);
  return flat.has('unknown') ? 'unknown' : [...flat].join(' | ');
};

/** Type of a value sent to Dolibarr. */
export function inputType(phpType: string): string {
  return union(
    unionParts(phpType).map((part) => {
      if (NUMBER.test(part)) return 'number';
      if (part === 'string' || /^datetime$/i.test(part)) return 'string';
      if (part === 'bool' || part === 'boolean') return 'boolean';
      if (part === 'null') return 'null';
      if (part === 'array') return 'Record<string, unknown> | unknown[]';
      return 'unknown';
    }),
  );
}

/** Fields that Dolibarr documents as string but also returns as number. */
const NUMERIC_FIELDS = new Set(['datem', 'remise_percent']);

/** Type of an entity field. Dolibarr returns numbers both as numbers and as strings. */
export function fieldType(phpType: string, entities: ReadonlySet<string>, field = ''): string {
  if (NUMERIC_FIELDS.has(field)) return 'number | string | null';
  const types = unionParts(phpType)
    .filter((part) => part !== 'null' && part !== "''")
    .flatMap((part) => {
      if (NUMBER.test(part)) return ['number', 'string'];
      if (part === 'string') return ['string'];
      if (part === 'bool' || part === 'boolean') return ['boolean', 'number', 'string'];
      if (entities.has(part.replace(/\[\]$/, ''))) return [part];
      return ['unknown'];
    });
  return union([...types, 'null']);
}

export function returnType(route: ManifestRoute, entities: ReadonlySet<string>): string {
  const override = RETURN_OVERRIDES[`${route.resource}.${route.method}`];
  if (override) return override;

  const entity = ENTITY_BY_RESOURCE[route.resource];
  if (route.method === 'index' && entity) return `${entity}[]`;

  const { returns } = route;
  if (entities.has(returns.replace(/\[\]$/, ''))) return returns;
  if (returns.startsWith('array{success:array{')) return 'SuccessResponse';
  if (returns.startsWith('array{filename:')) return 'DocumentContent';
  if (entity && ENTITY_METHOD.test(route.method) && unionParts(returns).some((p) => OBJECT_TYPES.has(p))) return entity;
  if (returns === 'int') return 'number';
  if (returns === 'float') return 'number | string';
  if (returns === 'string') return 'string';
  return 'unknown';
}

/** Entity that a free-form body creates or updates, if it is one. */
export function bodyEntity({ resource, method }: ManifestRoute): string | undefined {
  if (/^(post|put)([bB]y\w+)?$/.test(method)) return ENTITY_BY_RESOURCE[resource];
  if (resource === 'Users' && /^(post|put)Groups$/.test(method)) return 'UserGroup';
  if (resource === 'Recruitments') return `Recruitment${method.replace(/^(post|put)/, '')}`;
  return undefined;
}
