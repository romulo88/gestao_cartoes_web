"use client";

import { useState } from "react";
import { reenviarConfirmacao } from "@/lib/api";

/**
 * "Confirme seu e-mail" com botão de reenviar o link. Usado depois do cadastro e no login de
 * conta ainda não confirmada. O servidor responde igual exista ou não a conta (e manda no máx.
 * 3 por hora), então a tela sempre diz "enviado".
 */
export function AvisoConfirmarEmail({ email, titulo }: { email: string; titulo?: string }) {
  const [estado, setEstado] = useState<"" | "enviando" | "enviado" | "falhou">("");

  async function reenviar() {
    setEstado("enviando");
    try {
      await reenviarConfirmacao(email);
      setEstado("enviado");
    } catch {
      setEstado("falhou");
    }
  }

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
      <p className="font-medium">{titulo ?? "Confirme seu e-mail para entrar"}</p>
      <p className="mt-1">
        Enviamos um link para <b className="break-all">{email}</b>. Abra o e-mail e clique em{" "}
        <b>Confirmar e-mail</b> (o link vale 24 horas). Não achou? Olhe também no spam e nas promoções.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={reenviar}
          disabled={estado === "enviando"}
          className="rounded-full border border-blue-300 bg-white px-4 py-1.5 text-xs font-medium text-blue-800 transition hover:bg-blue-100 disabled:opacity-50"
        >
          {estado === "enviando" ? "Reenviando..." : "Reenviar o link"}
        </button>
        {estado === "enviado" && <span className="text-xs text-emerald-700">Enviado. Confira sua caixa de entrada.</span>}
        {estado === "falhou" && <span className="text-xs text-red-600">Não foi possível reenviar. Tente de novo.</span>}
      </div>
    </div>
  );
}
