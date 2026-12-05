import type { Request } from 'express';
import { BoardAccessContext, RequestIdentity, normalizeProfileType, normalizeWorkstationUser } from '@lemon/boards-sdk';

const DEFAULT_PROFILE_ID = process.env.DEFAULT_PROFILE_ID || '1f3e6a64-721c-4d1d-8d52-6c3f4e30d30b';
const DEFAULT_PROFILE_NAME = process.env.DEFAULT_PROFILE_NAME || 'Мой Дом (Игрок)';
const DEFAULT_MCP_AGENT_PROFILE_ID =
  process.env.DEFAULT_MCP_AGENT_PROFILE_ID || 'a7e49c10-9100-4b22-a811-9000a6e17001';
const DEFAULT_MCP_AGENT_NAME = process.env.DEFAULT_MCP_AGENT_NAME || 'Antigravity Agent';

export interface IdentityOptions {
  /** MCP controller forces the MCP contour even without an x-mcp-client header. */
  isMcp?: boolean;
}

function header(req: Request, name: string): string | undefined {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Browsers percent-encode Cyrillic header values; tolerate raw values too. */
function decodedHeader(req: Request, name: string): string | undefined {
  const raw = header(req, name);
  if (!raw) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Resolves the caller from the LemonStack identity headers.
 * The bundle is intentionally header-based (same contract as TimeLines):
 * `x-profile-id`, `x-profile-name`, `x-profile-type`, `x-workstation-user`,
 * `x-api-key` / `Authorization`, `x-admin-token`, `x-mcp-client`.
 */
export function resolveIdentity(req: Request, options: IdentityOptions = {}): RequestIdentity {
  const mcpHeader = header(req, 'x-mcp-client');
  const isMcp = Boolean(options.isMcp) || mcpHeader === 'true' || mcpHeader === '1';
  const apiKey = header(req, 'x-api-key');
  const authorization = header(req, 'authorization');
  const isTokenAuth = Boolean(apiKey || authorization) || isMcp;

  const explicitProfileId = header(req, 'x-profile-id');
  const explicitProfileType = header(req, 'x-profile-type');
  const profileType = explicitProfileType
    ? normalizeProfileType(explicitProfileType)
    : isMcp
      ? 'AGENT'
      : 'HUMAN';

  const profileId =
    explicitProfileId || (isMcp ? DEFAULT_MCP_AGENT_PROFILE_ID : DEFAULT_PROFILE_ID);
  const profileName =
    decodedHeader(req, 'x-profile-name') ||
    (isMcp ? DEFAULT_MCP_AGENT_NAME : DEFAULT_PROFILE_NAME);

  const adminToken = process.env.ADMIN_TOKEN?.trim();
  const isAdmin = Boolean(adminToken) && header(req, 'x-admin-token') === adminToken;

  return {
    profileId,
    profileName,
    profileType,
    workstationUser: normalizeWorkstationUser(decodedHeader(req, 'x-workstation-user')),
    isMcp,
    isTokenAuth,
    isAdmin,
  };
}

export function toAccessContext(identity: RequestIdentity): BoardAccessContext {
  return {
    isAdmin: identity.isAdmin,
    isAgent: identity.profileType === 'AGENT',
    isMcp: identity.isMcp,
    isTokenAuth: identity.isTokenAuth,
  };
}

export const SEED_IDENTITY: RequestIdentity = {
  profileId: DEFAULT_PROFILE_ID,
  profileName: DEFAULT_PROFILE_NAME,
  profileType: 'HUMAN',
  workstationUser: 'ПК-1',
  isMcp: false,
  isTokenAuth: false,
  isAdmin: false,
};
