"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { AuthLayout, BrandMark } from "@/components/auth-layout";
import { Button, Erro, Input } from "@/components/ui";
import { redefinirSenha } from "@/lib/api";
import { limparSessao } from "@/lib/session";

/** Senha nova pelo link do e-mail (`/redefinir-senha#<token>`: o token fica depois do "#",
 * fora dos logs do servidor). Ao salvar, todos os aparelhos conectados saem. */
export default function RedefinirSenhaPage() {
  const [token, setToken] = useState<string | null>(null);
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    const lido = window.location.hash.slice(1);
    // O efeito pode rodar duas vezes (StrictMode): a 2ª já acha o hash limpo e não pode
    // apagar o token lido na 1ª.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o hash só existe no navegador
    setToken((atual) => lido || atual || "");
    // Tira o token da barra de endereço (e do histórico) assim que lido.
    if (lido) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (senha !== confirma) return setErro("As senhas não conferem.");
    setEnviando(true);
    try {
      await redefinirSenha(token ?? "", senha);
      // Sessão antiga neste navegador (se houver) não vale mais: entra de novo com a senha nova.
      limparSessao();
      setPronto(true);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  const semToken = token !== null && token === "";

  return (
    <AuthLayout>
      <BrandMark />
      <h2 className="text-center text-xl font-semibold text-slate-900">Criar senha nova</h2>
      {pronto ? (
        <div className="mt-8 space-y-4">
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Senha alterada. Os aparelhos que estavam conectados saíram; entre de novo com a senha nova.
          </p>
          <Link
            href="/login"
            className="block w-full rounded-full bg-slate-900 px-6 py-2.5 text-center text-sm font-medium text-white transition hover:bg-slate-800"
          >
            Ir para o login
          </Link>
        </div>
      ) : semToken ? (
        <p className="mt-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Link incompleto. Abra o link do e-mail de novo ou peça outro em &quot;Esqueci minha senha&quot;.
        </p>
      ) : (
        <form onSubmit={salvar} className="mt-8 space-y-4">
          <Input type="password" placeholder="Senha nova (mín. 8 caracteres)" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
          <Input type="password" placeholder="Repita a senha nova" autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value)} required />
          <Erro mensagem={erro} />
          <Button type="submit" disabled={enviando || token === null} className="w-full">
            {enviando ? "Salvando..." : "Salvar senha nova"}
          </Button>
        </form>
      )}
      {!pronto && (
        <p className="mt-6 text-center text-sm text-slate-500">
          <Link href="/esqueci-senha" className="font-medium text-blue-600 hover:underline">
            Pedir outro link
          </Link>
          {" · "}
          <Link href="/login" className="font-medium text-blue-600 hover:underline">
            Login
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
