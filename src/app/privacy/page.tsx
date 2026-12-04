import type { Metadata } from "next";
import { Capabilities, LocalData } from "@/components/Settings";
import { PageTitle, Section } from "@/components/ui";
import { models } from "@/lib/ai/models";

export const metadata: Metadata = { title: "Privacy" };

export default function Page() {
  return (
    <>
      <PageTitle title="Privacy">Your files stay on your device.</PageTitle>
      <Section title="Your files"><p>Tools read the files you choose into this tab and process them on your device. Results are saved with your browser’s normal download. Pocket has no server that receives files.</p></Section>
      <Section title="When the network is used">
        <ul className="list-disc space-y-2 pl-5">
          <li>The app’s own code, fonts and engines come from the site that hosts it. The host can log ordinary web requests, such as your IP address and the pages you load.</li>
          <li>AI tools (background removal, upscaling, speech to text, subtitles) download a model from Hugging Face the first time. Hugging Face sees that download request, not your file. Models used: {Object.values(models).map((m) => `${m.id} (${m.size})`).join(", ")}.</li>
          <li>P2P File Share and Whiteboard connect your browser directly to the other person’s. Each of you learns the other’s network address. If you turn on the STUN option, Google’s public STUN server also sees your IP address.</li>
          <li>Previewed Markdown and converted documents do not load remote pictures.</li>
        </ul>
      </Section>
      <Section title="Encrypted on this device">
        <ul className="list-disc space-y-2 pl-5">
          <li>Recent file names, sizes and thumbnails, kept copies (only if you turn that on), saved workflow steps and the whiteboard are encrypted with AES-256-GCM before they are written to this browser.</li>
          <li>The key is made on your device, cannot be exported and is never sent anywhere. Erasing all local data deletes it.</li>
          <li>This keeps the stored data unreadable as it sits on disk. It does not lock Pocket: someone using your unlocked browser can still open it and see your recent files.</li>
          <li>Results you download are ordinary files. To lock one, use Protect PDF or Encrypt File.</li>
        </ul>
      </Section>
      <Section title="Not encrypted"><p>Theme, language, favorites, tool history and preferences, which contain no file content. Downloaded engines and models stay in the browser cache.</p></Section>
      <Section title="Blocked connections"><p>A content security policy tells your browser to refuse connections from Pocket’s pages to other sites. The one exception is Hugging Face, for downloading AI models. P2P sharing connects only when you pair with someone.</p></Section>
      <Section title="Analytics"><p>None.</p></Section>
      <Section title="Limits"><p>Very large files can exceed the memory of a browser tab. Video, audio and AI tools depend on what your browser and hardware support. Each tool states its own limits.</p></Section>
      <Section title="Your browser"><Capabilities /></Section>
      <Section title="Erase"><LocalData /></Section>
    </>
  );
}
