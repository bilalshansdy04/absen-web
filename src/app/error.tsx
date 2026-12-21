"use client";
import { Problem } from "@/components/Feedback";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="mx-auto w-full max-w-xl p-6">
    <Problem text="Halaman gagal dimuat. Periksa koneksi dan coba lagi." retry={reset} />
  </main>;
}
