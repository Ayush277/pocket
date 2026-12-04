/**
 * A direct browser to browser connection. There is no signalling server: the two people
 * swap short codes themselves, for example in a chat message.
 */
async function pack(value: unknown) {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return btoa(String.fromCharCode(...new Uint8Array(await new Response(stream).arrayBuffer())));
}

async function unpack(code: string): Promise<RTCSessionDescriptionInit> {
  try {
    const bytes = Uint8Array.from(atob(code.replace(/\s/g, "")), (c) => c.charCodeAt(0));
    const value = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
    if (typeof value.sdp !== "string") throw new Error();
    return value;
  } catch {
    throw new Error("That code is not complete. Copy the whole code and try again.");
  }
}

const connection = (stun: boolean) => new RTCPeerConnection({ iceServers: stun ? [{ urls: "stun:stun.l.google.com:19302" }] : [] });

const gathered = (pc: RTCPeerConnection) =>
  new Promise<void>((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const timer = setTimeout(resolve, 5000);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      resolve();
    });
  });

export async function invite(stun: boolean, onChannel: (c: RTCDataChannel) => void) {
  const pc = connection(stun);
  const channel = pc.createDataChannel("pocket");
  channel.binaryType = "arraybuffer";
  channel.addEventListener("open", () => onChannel(channel));
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  return { pc, code: await pack(pc.localDescription), accept: async (answer: string) => pc.setRemoteDescription(await unpack(answer)) };
}

export async function join(code: string, stun: boolean, onChannel: (c: RTCDataChannel) => void) {
  const offer = await unpack(code);
  const pc = connection(stun);
  pc.addEventListener("datachannel", ({ channel }) => {
    channel.binaryType = "arraybuffer";
    if (channel.readyState === "open") onChannel(channel);
    else channel.addEventListener("open", () => onChannel(channel));
  });
  await pc.setRemoteDescription(offer);
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  return { pc, code: await pack(pc.localDescription) };
}
