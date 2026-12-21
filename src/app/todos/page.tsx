import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = { title: "To-dos" };

/** Supabase's starter example: reads the todos table with the publishable key. */
export default async function Page() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: todos, error } = await supabase.from("todos").select();

  return (
    <main className="mx-auto min-h-dvh max-w-xl px-5 py-10 sm:px-8 sm:py-16">
      <Link href="/" className="display text-xl text-grape">Memory Flash</Link>
      <h1 className="display mt-10 text-5xl">To-dos</h1>
      {error ? (
        <p role="alert" className="mt-6 text-lg text-bad">
          The to-do list couldn&apos;t be loaded. Create the table by running supabase/examples/todos.sql in Supabase&apos;s SQL Editor.
        </p>
      ) : todos?.length ? (
        <ul className="mt-8 grid gap-3">
          {todos.map((todo) => (
            <li key={todo.id} className="rounded-2xl bg-panel px-5 py-4 text-lg font-semibold shadow-[0_10px_24px_-14px_#6d45dd66]">{todo.name}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-lg text-muted">Nothing to do yet. Add rows to the todos table in Supabase and they appear here.</p>
      )}
    </main>
  );
}
