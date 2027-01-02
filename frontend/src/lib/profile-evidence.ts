// The operator binds a public roster to two independent, authenticated reports.
type Identity = { agent_id: string; version: string; protocol: string; capability: string };
type Stamp = { validated_at: string; expires_at: string; public_ref: string };
type Release = { publisher: string; product_id: string; version: string; transport: string; artifact_digest: string };
type Source = {
  identity: Identity; public: boolean; consent: boolean; release: Release;
  protocol_check?: Stamp & {
    agent_card: { agent_id: string; version: string; capabilities: string[]; protocols: string[] };
    capability: string; protocol: string; delegation: boolean; valid_until: string;
  };
  tool_binding?: Identity;
  tool_check?: {
    status: string; checked_at: string; expires_at: string; proof_ref: string;
    runtime: string; release: Release;
  };
};
export type PublicProfile = Identity & { compatibility: Stamp | null; behavior: Stamp | null };

const slug = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
// Keep the supported numeric forms and allow both prerelease and build identifiers.
const versionPattern = /^\d+(?:\.\d+){1,3}(?:-[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?(?:\+[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?$/;

export function current(value: Stamp | null, now: number): value is Stamp {
  return !!value && Date.parse(value.validated_at) <= now && now < Date.parse(value.expires_at);
}

function stamp(value: Stamp, now: number): Stamp | null {
  const { validated_at, expires_at, public_ref } = value;
  if (typeof public_ref !== 'string' || !/^proof:[a-zA-Z0-9._-]{1,100}$/.test(public_ref) ||
      ![validated_at, expires_at].every(x => typeof x === 'string' && /^\d{4}-.*T.*(Z|[+-]\d\d:\d\d)$/.test(x)) ||
      !current(value, now)) return null;
  return { validated_at: new Date(validated_at).toISOString(),
    expires_at: new Date(expires_at).toISOString(), public_ref };
}

function matches(a: Release, b: Release) {
  return !!a && !!b && [a.publisher, a.product_id, a.transport].every(s => typeof s === 'string' && slug.test(s))
    && typeof a.version === 'string' && a.version.length <= 96 && versionPattern.test(a.version)
    && /^sha256:[a-f0-9]{64}$/.test(a.artifact_digest)
    && a.artifact_digest === b.artifact_digest && a.publisher === b.publisher
    && a.product_id === b.product_id && a.version === b.version && a.transport === b.transport;
}

export function projectPublic(rows: Source[], now: number): PublicProfile[] {
  if (!Array.isArray(rows) || rows.length > 100) return [];
  const output: PublicProfile[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const { agent_id, version, protocol, capability } = row.identity;
    if (![agent_id, capability].every(x => typeof x === 'string' && slug.test(x))
        || typeof version !== 'string' || !versionPattern.test(version) || protocol !== '0.3.0') continue;
    if (seen.has(agent_id)) return []; // ambiguous active version or consent
    seen.add(agent_id);
    if (row.public !== true || row.consent !== true) continue;
    const p = row.protocol_check;
    const card = p?.agent_card;
    const compatibility = p?.delegation === true && card?.agent_id === agent_id && card.version === version
      && p.protocol === protocol && p.capability === capability
      && Array.isArray(card.protocols) && card.protocols.includes(protocol)
      && Array.isArray(card.capabilities) && card.capabilities.includes(capability)
      && Date.parse(p.expires_at) <= Date.parse(p.valid_until) ? stamp(p, now) : null;
    const tool = row.tool_check;
    const binding = row.tool_binding;
    const behavior = binding?.agent_id === agent_id && binding.version === version
      && binding.capability === capability && binding.protocol === protocol && tool?.status === 'verified' && typeof tool.runtime === 'string'
      && slug.test(tool.runtime) && matches(row.release, tool.release)
      ? stamp({ validated_at: tool.checked_at, expires_at: tool.expires_at, public_ref: tool.proof_ref }, now)
      : null;
    output.push({ agent_id, version, protocol, capability, compatibility, behavior });
  }
  return output;
}
