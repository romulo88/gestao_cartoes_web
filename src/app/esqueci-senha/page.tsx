"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { AuthLayout, BrandMark } from "@/components/auth-layout";
import { Button, Erro, Input } from "@/components/ui";
import { pedirRedefinicaoSenha } from "@/lib/api";

/** Pede o link de senha nova. A resposta é sempre a mesma, exista ou não a conta. */
export default function EsqueciSenhaPage() {
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await pedirRedefinicaoSenha(email.trim());
      setEnviado(true);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível enviar. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthLayout>
      <BrandMark />
      <h2 className="text-center text-xl font-semibold text-slate-900">Esqueci minha senha</h2>
      {enviado ? (
        <div className="mt-8 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p>
            Se <b className="break-all">{email.trim()}</b> tiver conta, enviamos um link para criar uma senha nova.
          </p>
          <p className="text-emerald-800">
            O link vale 30 minutos. Não chegou? Veja a caixa de spam ou peça de novo daqui a pouco.
          </p>
        </div>
      ) : (
        <form onSubmit={enviar} className="mt-8 space-y-4">
          <p className="text-sm text-slate-600">Informe o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.</p>
          <Input type="email" placeholder="E-mail" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Erro mensagem={erro} />
          <Button type="submit" disabled={enviando} className="w-full">
            {enviando ? "Enviando..." : "Enviar link"}
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-slate-500">
        <Link href="/login" className="font-medium text-blue-600 hover:underline">
          Voltar para o login
        </Link>
      </p>
    </AuthLayout>
  );
}
