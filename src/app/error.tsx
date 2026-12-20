"use client";
import { Notice } from "@/components/ui";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Notice title="This page stopped working" action={<button type="button" className="btn btn-go" onClick={reset}>Reload this page</button>}>
      Your score is saved on the server. Reload to carry on.
    </Notice>
  );
}
