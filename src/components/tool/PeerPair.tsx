"use client";

import { useEffect, useRef, useState } from "react";
import { InkCheckbox } from "@/components/relic/ink-checkbox";
import { invite, join } from "@/lib/peer";
import { CopyButton, errorText, Field } from "./ui";

/** The two step code exchange that connects two browsers. */
export function PeerPair({ onChannel }: { onChannel: (c: RTCDataChannel | undefined) => void }) {
  const [role, setRole] = useState<"host" | "guest">();
  const [mine, setMine] = useState("");
  const [theirs, setTheirs] = useState("");
  const [stun, setStun] = useState(false);
  const [state, setState] = useState("");
  const [error, setError] = useState("");
  const peer = useRef<RTCPeerConnection>(undefined);
  const accept = useRef<(code: string) => Promise<void>>(undefined);

  useEffect(() => () => peer.current?.close(), []);

  const connected = (channel: RTCDataChannel) => {
    setState("Connected");
    channel.addEventListener("close", () => { setState("The connection closed"); onChannel(undefined); });
    onChannel(channel);
  };
  const watch = (pc: RTCPeerConnection) => {
    peer.current = pc;
    pc.addEventListener("connectionstatechange", () => pc.connectionState === "failed" && setError("Could not connect. If you are on different networks, turn on the STUN option and start again. Some networks block direct connections."));
  };
  const guard = (work: () => Promise<void>) => async () => {
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    }
  };
  const reset = () => {
    peer.current?.close();
    onChannel(undefined);
    setRole(undefined);
    setMine("");
    setTheirs("");
    setState("");
    setError("");
  };

  if (state === "Connected") return <p role="status" className="card flex items-center justify-between gap-3 p-3"><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-ok" /> Connected directly</span><button type="button" className="btn" onClick={reset}>Disconnect</button></p>;

  return (
    <div className="card space-y-3 p-4">
      {!role ? (
        <>
          <InkCheckbox label="Connect across different networks (uses Google's public STUN server, which sees your IP address)" checked={stun} onCheckedChange={setStun} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" onClick={guard(async () => { setRole("host"); const p = await invite(stun, connected); watch(p.pc); accept.current = p.accept; setMine(p.code); })}>Start a session</button>
            <button type="button" className="btn" onClick={() => setRole("guest")}>Join with a code</button>
          </div>
        </>
      ) : role === "host" ? (
        <>
          <Field label="1. Send this code to the other person"><textarea readOnly name="mine" rows={3} className="input font-mono text-xs" value={mine || "Preparing…"} /></Field>
          <CopyButton text={mine} label="Copy code" />
          <Field label="2. Paste the code they send back"><textarea name="theirs" rows={3} className="input font-mono text-xs" value={theirs} onChange={(e) => setTheirs(e.target.value)} /></Field>
          <button type="button" className="btn btn-primary" disabled={!theirs.trim()} onClick={guard(async () => { setState("Connecting"); await accept.current!(theirs); })}>Connect</button>
        </>
      ) : (
        <>
          <Field label="1. Paste the code you received"><textarea name="theirs" rows={3} className="input font-mono text-xs" value={theirs} onChange={(e) => setTheirs(e.target.value)} /></Field>
          {!mine && <button type="button" className="btn btn-primary" disabled={!theirs.trim()} onClick={guard(async () => { const p = await join(theirs, stun, connected); watch(p.pc); setMine(p.code); setState("Waiting for the other person"); })}>Create reply code</button>}
          <InkCheckbox label="Across networks (STUN)" checked={stun} onCheckedChange={setStun} />
          {mine && <><Field label="2. Send this reply back"><textarea readOnly name="mine" rows={3} className="input font-mono text-xs" value={mine} /></Field><CopyButton text={mine} label="Copy reply" /></>}
        </>
      )}
      {state && <p role="status" className="text-sm text-muted-foreground">{state}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {role && <button type="button" className="text-sm underline" onClick={reset}>Start over</button>}
    </div>
  );
}
