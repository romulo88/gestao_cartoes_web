"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthLayout, BrandMark } from "@/components/auth-layout";
import { Button, Erro, Input } from "@/components/ui";
import { emailNaoConfirmado, login } from "@/lib/api";
import { AvisoConfirmarEmail } from "@/components/aviso-confirmar-email";
import { guardarAcessoAte, salvarSessao } from "@/lib/session";
import { useSessaoOpcional } from "@/lib/use-sessao";

export default function LoginPage() {
  const router = useRouter();
  const { sessao } = useSessaoOpcional();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  // Desmarcado por padrão: o modo normal (fechar o navegador desloga) é o seguro para
  // computador de outra pessoa.
  const [manterConectado, setManterConectado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Senha certa, mas o e-mail ainda não foi confirmado: mostra o aviso com "reenviar".
  const [naoConfirmado, setNaoConfirmado] = useState(false);

  // Já logado ao abrir a tela → painel. Durante o envio quem decide é `entrar` (pode ser /renovar).
  useEffect(() => {
    if (sessao && !enviando) router.replace("/painel");
  }, [sessao, enviando, router]);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setNaoConfirmado(false);
    setEnviando(true);
    try {
      const r = await login(email, senha, manterConectado);
      salvarSessao(
        { token: r.token, usuarioId: r.usuarioId, nome: r.nome, email: r.email, admin: r.admin },
        r.tokenAparelho && r.aparelhoId != null ? { token: r.tokenAparelho, id: r.aparelhoId } : null,
      );
      guardarAcessoAte(r.acessoAte);
      // Acesso vencido entra, mas cai direto na tela de pagamento do plano.
      router.replace(r.acessoVencido ? "/renovar" : "/painel");
    } catch (err) {
      if (emailNaoConfirmado(err)) setNaoConfirmado(true);
      else setErro(err instanceof Error ? err.message : "Não foi possível entrar.");
      setEnviando(false);
    }
  }

  return (
    <AuthLayout>
      <BrandMark />
      <h2 className="text-center text-xl font-semibold text-slate-900">Entrar</h2>
      <form onSubmit={entrar} className="mt-8 space-y-4">
        <Input type="email" placeholder="E-mail" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input type="password" placeholder="Senha" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={manterConectado}
            onChange={(e) => setManterConectado(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-slate-900"
          />
          <span>
            Manter conectado neste aparelho
            <span className="block text-xs text-slate-500">Por 30 dias. Não marque em computador de outra pessoa.</span>
          </span>
        </label>
        {naoConfirmado && <AvisoConfirmarEmail email={email} />}
        <Erro mensagem={erro} />
        <Button type="submit" disabled={enviando} className="w-full">
          {enviando ? "Entrando..." : "Entrar"}
        </Button>
        <p className="text-center text-sm">
          <Link href="/esqueci-senha" className="text-slate-500 hover:text-blue-600 hover:underline">
            Esqueci minha senha
          </Link>
        </p>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-medium text-blue-600 hover:underline">
          Criar conta
        </Link>
      </p>
      <p className="mt-4 text-center text-xs">
        <Link href="/privacidade" className="text-slate-400 hover:text-blue-600 hover:underline">
          Política de privacidade
        </Link>
      </p>
    </AuthLayout>
  );
}
