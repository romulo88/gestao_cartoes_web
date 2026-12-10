"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthLayout, BrandMark } from "@/components/auth-layout";
import { Button, Erro } from "@/components/ui";
import { Assinatura, sairDoAparelho, verAssinatura, verificarAcesso } from "@/lib/api";
import { brl, dataBr } from "@/lib/format";
import { aparelhoAtual, guardarAcessoAte, guardarTokenRenovado, limparSessao } from "@/lib/session";
import { useSessaoObrigatoria } from "@/lib/use-sessao";

/**
 * Plano anual por Pix (liberação MANUAL): QR/copia e cola com o valor e o código da conta,
 * WhatsApp da Romtech para o comprovante e "Já paguei, verificar". Quem chega aqui com o acesso
 * vencido não tem menu (a API responde 402 em tudo, menos /api/auth e /api/assinatura).
 */
export default function RenovarPage() {
  const router = useRouter();
  const sessao = useSessaoObrigatoria();
  const [dados, setDados] = useState<Assinatura | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [aindaNao, setAindaNao] = useState(false);

  useEffect(() => {
    if (!sessao) return;
    verAssinatura()
      .then(setDados)
      .catch((e) => setErro(e instanceof Error ? e.message : "Não foi possível carregar o plano."));
  }, [sessao]);

  if (!sessao) return null;

  async function copiar() {
    if (!dados) return;
    try {
      await navigator.clipboard.writeText(dados.pixCopiaECola);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setErro("Não foi possível copiar. Selecione o código e copie à mão.");
    }
  }

  async function verificar() {
    setVerificando(true);
    setAindaNao(false);
    setErro(null);
    try {
      const r = await verificarAcesso();
      guardarTokenRenovado(r.token);
      guardarAcessoAte(r.acessoAte);
      if (r.acessoVencido) setAindaNao(true);
      else router.replace("/painel");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível verificar.");
    } finally {
      setVerificando(false);
    }
  }

  function sair() {
    const aparelho = aparelhoAtual();
    if (aparelho) sairDoAparelho(aparelho.token);
    limparSessao();
    router.replace("/login");
  }

  const mensagemZap = dados
    ? `Olá! Paguei o plano anual do Minhas finanças (${brl(dados.preco)}).\nE-mail: ${sessao.email}\nCódigo: ${dados.codigo}\nSegue o comprovante.`
    : "";
  const linkZap = dados ? `https://wa.me/${dados.whatsapp}?text=${encodeURIComponent(mensagemZap)}` : "#";

  return (
    <AuthLayout>
      <BrandMark />
      {dados ? (
        <>
          <h2 className="text-center text-xl font-semibold text-slate-900">
            {dados.vencido ? "Seu acesso venceu" : "Renovar o plano"}
          </h2>
          <p className="mt-2 text-center text-sm text-slate-500">
            {dados.vencido
              ? `Venceu em ${dataBr(dados.acessoAte)}. Seus dados estão guardados: é só renovar para continuar.`
              : dados.acessoAte
                ? `Seu acesso vai até ${dataBr(dados.acessoAte)}. Renovando antes, o ano novo começa depois dessa data.`
                : "Sua conta está sem prazo de acesso."}
          </p>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-center">
            <p className="text-sm text-slate-500">Plano anual</p>
            <p className="mt-1 text-3xl font-semibold text-slate-900">{brl(dados.preco)}</p>
            <p className="text-xs text-slate-400">12 meses de acesso · pagamento único por Pix</p>

            {/* eslint-disable-next-line @next/next/no-img-element -- data URL gerada pela API */}
            <img src={dados.pixQrCode} alt="QR Code do Pix" className="mx-auto mt-4 h-52 w-52" />
            <p className="mt-1 text-xs text-slate-400">Para {dados.recebedor}</p>

            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-left">
              <p className="text-xs font-medium text-slate-600">Pix copia e cola</p>
              <p className="mt-1 break-all font-mono text-[11px] leading-4 text-slate-500 select-all">{dados.pixCopiaECola}</p>
            </div>
            <Button variant="secondary" onClick={copiar} className="mt-3 w-full">
              {copiado ? "Copiado ✓" : "Copiar código Pix"}
            </Button>
            <p className="mt-3 text-xs text-slate-500">
              Código da sua conta: <strong className="font-mono text-slate-700">{dados.codigo}</strong> (já vai no Pix)
            </p>
          </div>

          <ol className="mt-6 space-y-2 text-sm text-slate-600">
            <li>
              <strong className="text-slate-900">1.</strong> Pague o Pix pelo app do seu banco.
            </li>
            <li>
              <strong className="text-slate-900">2.</strong> Envie o comprovante no WhatsApp da Romtech.
            </li>
            <li>
              <strong className="text-slate-900">3.</strong> Conferido o pagamento, liberamos 1 ano de acesso.
            </li>
          </ol>

          <a
            href={linkZap}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 block w-full rounded-full bg-emerald-600 px-6 py-2.5 text-center text-sm font-medium text-white transition hover:bg-emerald-700"
          >
            Enviar comprovante no WhatsApp
          </a>

          {dados.vencido && (
            <Button variant="secondary" onClick={verificar} disabled={verificando} className="mt-3 w-full">
              {verificando ? "Verificando..." : "Já paguei, verificar liberação"}
            </Button>
          )}
          {aindaNao && (
            <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Ainda não liberado. Assim que conferirmos o Pix, o acesso volta - tente de novo daqui a pouco.
            </p>
          )}
          <div className="mt-3">
            <Erro mensagem={erro} />
          </div>

          <p className="mt-6 text-center text-sm text-slate-500">
            {!dados.vencido && (
              <>
                <Link href="/painel" className="text-blue-600 hover:underline">
                  Voltar ao painel
                </Link>
                {" · "}
              </>
            )}
            <button onClick={sair} className="text-slate-500 hover:text-blue-600 hover:underline">
              Sair
            </button>
          </p>
        </>
      ) : (
        <>
          <Erro mensagem={erro} />
          {!erro && <p className="text-center text-sm text-slate-400">Carregando...</p>}
        </>
      )}
    </AuthLayout>
  );
}
