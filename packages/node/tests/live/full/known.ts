/**
 * Endpoints that cannot answer successfully because of an error in Dolibarr 23.0.3 itself.
 * The test still calls them, and it fails as soon as one of them starts to work.
 */
export const dolibarrErrors: Record<string, string> = {
  'expenseReports.updatePayment': 'saves the payment, then loads an expense report with the id of the payment',
  'paiements.update': 'calls Paiement::update(), which does not exist',
  'projects.getByRefExt': 'neither create nor update of a project stores ref_ext',
  'proposals.getByRefExt': 'Propal::fetch() ignores ref_ext and searches for id 0',
  'supplierProposals.update': 'calls SupplierProposal::update(), which exists only for its lines',
  'tasks.addTimeSpent': 'Restler crashes on the documented type datetime|string',
  'tasks.getTimeSpentByID': 'needs an entry, and addTimeSpent cannot create one',
  'tasks.updateTimeSpent': 'needs an entry, and addTimeSpent cannot create one',
  'tasks.deleteTimeSpent': 'needs an entry, and addTimeSpent cannot create one',
  'thirdparties.getSalesRepresentatives': 'expects a list from Societe::fetch(), which returns a number',
  'users.getUserNotification': 'Notify::create() does not store the user',
  'users.updateUserNotification': 'Notify::create() does not store the user',
  'users.deleteUserNotification': 'Notify::create() does not store the user',
  'warehouses.update': 'checks the access against the wrong table and always refuses',
  'warehouses.delete': 'checks the access against the wrong table and always refuses',
};

/** Endpoints that need a right, a setting or a record that the API itself cannot provide. */
export const needsSetup: Record<string, string> = {
  'accountancy.exportData': 'right to export the accounting',
  'auth.login': 'right of the test user to change itself',
  'auth.loginUnsecured': 'right of the test user to change itself',
  'invoices.getTemplateInvoice': 'a template invoice',
  'products.getCustomerPricesPerCustomer': 'price mode "per customer"',
  'products.getCustomerPricesPerQuantity': 'price mode "per quantity"',
  'products.getCustomerPricesPerSegment': 'price mode "per segment"',
  'setup.getEtablishmentByID': 'an establishment',
  'setup.getListOfPublicHolidays': 'right to read leave requests',
  'thirdparties.setThirdpartyPriceLevel': 'price mode "per segment"',
  'users.setPassword': 'setting API_ALLOW_PASSWORD_RESET',
  'webhook.create': 'rights on webhooks',
  'webhook.delete': 'rights on webhooks',
  'webhook.get': 'rights on webhooks',
  'webhook.list': 'rights on webhooks',
  'webhook.listTriggers': 'rights on webhooks',
  'webhook.update': 'rights on webhooks',
  'workstations.get': 'a workstation',
  'workstations.getByRef': 'a workstation',
};
