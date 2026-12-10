"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthLayout, BrandMark } from "@/components/auth-layout";
import { confirmarEmail } from "@/lib/api";
import { guardarAcessoAte, salvarSessao } from "@/lib/session";

/** Link do e-mail de confirmação (`/confirmar-email#<token>`: o token fica depois do "#",
 * fora dos logs do servidor). Confirma e já entra, direto para Cartões (conta nova). */
export default function ConfirmarEmailPage() {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  // O efeito pode rodar duas vezes (StrictMode): o link só vale uma vez, então confirma uma só.
  const iniciado = useRef(false);

  useEffect(() => {
    if (iniciado.current) return;
    iniciado.current = true;
    const token = window.location.hash.slice(1);
    // Tira o token da barra de endereço (e do histórico) assim que lido.
    if (token) window.history.replaceState(null, "", window.location.pathname);
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- o hash só existe no navegador
      setErro("Link incompleto. Abra o link do e-mail de novo.");
      return;
    }
    confirmarEmail(token)
      .then((r) => {
        salvarSessao({ token: r.token, usuarioId: r.usuarioId, nome: r.nome, email: r.email, admin: r.admin });
        guardarAcessoAte(r.acessoAte);
        router.replace(r.acessoVencido ? "/renovar" : "/cartoes");
      })
      .catch((err) => setErro(err instanceof Error ? err.message : "Não foi possível confirmar. Tente de novo."));
  }, [router]);

  return (
    <AuthLayout>
      <BrandMark />
      <h2 className="text-center text-xl font-semibold text-slate-900">Confirmar e-mail</h2>
      {erro ? (
        <div className="mt-8 space-y-4">
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{erro}</p>
          <Link
            href="/login"
            className="block w-full rounded-full bg-slate-900 px-6 py-2.5 text-center text-sm font-medium text-white transition hover:bg-slate-800"
          >
            Ir para o login
          </Link>
        </div>
      ) : (
        <p className="mt-8 text-center text-sm text-slate-500">Confirmando seu e-mail...</p>
      )}
    </AuthLayout>
  );
}
