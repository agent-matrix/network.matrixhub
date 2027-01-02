'use client';

import { useEffect, useState } from 'react';
import { current, type PublicProfile } from '../lib/profile-evidence';

let pending: Promise<PublicProfile[]> | undefined;

function load() {
  if (!pending) {
    pending = fetch('/profile-evidence', { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000) })
      .then(r => r.ok ? r.json() : [])
      .then(data => Array.isArray(data) ? data : [])
      .catch(() => [])
      .finally(() => { pending = undefined; });
  }
  return pending;
}

function Marks({ id, version }: { id: string; version?: string }) {
  const [record, setRecord] = useState<PublicProfile>();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      load().then(rows => {
        if (active) {
          setNow(Date.now());
          setRecord(rows.find(entry => entry.agent_id === id && (!version || entry.version === version)));
        }
      });
    };
    refresh();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      clearInterval(clock);
      clearInterval(poll);
      window.removeEventListener('focus', refresh);
    };
  }, [id, version]);

  const protocol = record?.compatibility;
  const tool = record?.behavior;
  return (
    <div data-profile-evidence={id} className="my-3 min-w-0 text-left text-xs leading-5 text-gray-600">
      {record && <div className="break-all font-medium">{record.capability} · v{record.version}</div>}
      <div className="flex flex-wrap gap-1">
        <span className="rounded bg-slate-100 px-2">
          {protocol && current(protocol, now) ? 'A2A ' + record?.protocol + ' compatible' : 'Protocol unknown'}
        </span>
        <span className="rounded bg-slate-100 px-2">
          {tool && current(tool, now) ? 'Tool verified' : 'Tool unverified'}
        </span>
      </div>
      {[protocol, tool].map((proof, i) => proof && current(proof, now) ? (
        <details key={i} className="mt-1 break-all">
          <summary className="cursor-pointer">{i ? 'Tool check' : 'Protocol check'}</summary>
          {proof.public_ref}<br />Checked {proof.validated_at}<br />Expires {proof.expires_at}
        </details>
      ) : null)}
    </div>
  );
}

export default function ProfileEvidence({ id, version }: { id?: string; version?: string }) {
  if (!id || process.env.NEXT_PUBLIC_PROFILE_EVIDENCE !== '1') return null;
  return <Marks key={id + '/' + version} id={id} version={version} />;
}
