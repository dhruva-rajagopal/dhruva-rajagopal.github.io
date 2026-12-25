// Role words, used only to match names (promptBuilder.js hideNames). Never shown on the page.

/**
 * Words for a role, a team or a company part. "Who asked" is often filled in
 * with a role only ("Security team"), and these words must never be hidden as
 * if they were a person's name.
 */
export const ROLE_NAME_WORDS = Object.freeze([
  'the', 'a', 'an', 'of', 'and', 'for', 'in', 'at', 'our', 'their', 'client', 'customer', 'supplier', 'vendor', 'partner', 'provider',
  'team', 'group', 'unit', 'department', 'dept', 'office', 'division', 'function', 'company', 'business', 'side', 'board', 'committee', 'council',
  'lead', 'leader', 'leads', 'head', 'chief', 'manager', 'managers', 'management', 'director', 'officer', 'owner', 'coordinator', 'administrator',
  'admin', 'analyst', 'architect', 'engineer', 'engineering', 'developer', 'development', 'specialist', 'consultant', 'controller', 'auditor',
  'auditors', 'assistant', 'deputy', 'senior', 'junior', 'principal', 'global', 'regional', 'local', 'internal', 'external', 'vice', 'president',
  'security', 'service', 'services', 'desk', 'delivery', 'account', 'accounts', 'contract', 'project', 'program', 'programme', 'product', 'process',
  'finance', 'financial', 'procurement', 'purchasing', 'legal', 'audit', 'risk', 'compliance', 'privacy', 'data', 'protection', 'governance',
  'policy', 'quality', 'operations', 'operational', 'support', 'infrastructure', 'network', 'cloud', 'platform', 'database', 'storage', 'backup',
  'windows', 'linux', 'application', 'applications', 'app', 'apps', 'software', 'system', 'systems', 'technology', 'technical', 'information',
  'digital', 'web', 'integration', 'testing', 'test', 'change', 'incident', 'problem', 'release', 'logistics', 'supply', 'chain', 'warehouse',
  'store', 'stores', 'sales', 'marketing', 'human', 'resources', 'payroll', 'people', 'training', 'communications', 'facilities', 'site',
  'shop', 'shops', 'retail', 'branch', 'factory', 'plant', 'production', 'manufacturing', 'planning', 'maintenance', 'transport', 'inventory',
  'orders', 'billing', 'treasury', 'tax', 'insurance', 'research', 'strategy', 'health', 'safety', 'monitoring', 'alert', 'alerts', 'automated',
  'automatic', 'tool', 'tools', 'server', 'servers', 'access', 'identity', 'architecture', 'design', 'reporting', 'analytics', 'helpdesk', 'call',
  'centre', 'center', 'night', 'shift', 'duty', 'on', 'phone', 'email', 'portal', 'ticket', 'queue', 'mailbox', 'online', 'website', 'mobile',
  'workplace', 'colleague', 'colleagues', 'devops', 'dev', 'ops', 'qa', 'noc', 'erp', 'bi',
  'request', 'requester', 'reviewer', 'user', 'users', 'staff', 'member', 'it', 'hr', 'ciso', 'cio', 'cto', 'cfo', 'ceo', 'coo', 'soc', 'pmo', 'vp',
]);
