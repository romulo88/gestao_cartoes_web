import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/auth-layout";
import { NOME_PRODUTO } from "@/lib/marca";

export const metadata: Metadata = { title: `Política de privacidade · ${NOME_PRODUTO}` };

/** Data da versão em vigor - trocar sempre que o texto mudar. */
const ATUALIZADA_EM = "14 de dezembro de 2026";
/** Mesmo WhatsApp da tela de renovação (app.whatsapp no backend). */
const WHATSAPP = "5579998685492";

/** Página pública (sem login): linkada no cadastro, no login e na importação de fatura. */
export default function PrivacidadePage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-12">
      <article className="mx-auto max-w-2xl rounded-xl bg-white p-8 shadow-sm ring-1 ring-slate-200 sm:p-10">
        <BrandMark />
        <h1 className="text-2xl font-semibold text-slate-900">Política de privacidade</h1>
        <p className="mt-1 text-sm text-slate-500">Atualizada em {ATUALIZADA_EM}</p>

        <div className="mt-8 space-y-8 text-sm leading-6 text-slate-700">
          <Secao titulo="Quem somos">
            <p>
              O {NOME_PRODUTO} é um serviço da Romtech Soluções (CNPJ 43.267.577/0001-77), Belo Horizonte - MG, que é a
              controladora dos seus dados pessoais nos termos da Lei Geral de Proteção de Dados (Lei 13.709/2018 - LGPD).
            </p>
          </Secao>

          <Secao titulo="Quais dados guardamos">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Cadastro:</strong> o nome como você quer ser chamado, o e-mail e a senha (guardada só como um código
                cifrado, que nem nós conseguimos ler).
              </li>
              <li>
                <strong>O que você lança no sistema:</strong> contas, cartões (apelido, bandeira, os 4 últimos dígitos se você
                informar, limite, dias de fechamento e vencimento - nunca o número completo), compras, parcelas, receitas, despesas, contas fixas, categorias e
                orçamento.
              </li>
              <li>
                <strong>Acesso:</strong> datas de login e, se você marcar &quot;Manter conectado&quot;, um identificador do
                aparelho para não pedir a senha de novo por 30 dias.
              </li>
              <li>
                <strong>Pagamento do plano:</strong> a data de liberação e de vencimento do acesso. O Pix é feito no seu banco;
                não recebemos dados bancários nem de cartão.
              </li>
            </ul>
          </Secao>

          <Secao titulo="Importar fatura em PDF">
            <p>
              Quando você usa &quot;Importar fatura&quot;, o PDF é enviado a um serviço de inteligência artificial de
              terceiro (Anthropic, PBC, nos Estados Unidos) só para identificar as compras parceladas. O resultado aparece
              para você conferir e só é gravado se você clicar em &quot;Cadastrar&quot;.
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>O PDF não fica guardado no {NOME_PRODUTO}: é lido e descartado.</li>
              <li>
                Se o PDF tiver senha, ela é usada só para abrir o arquivo naquele momento e não é guardada nem registrada.
              </li>
              <li>
                O fornecedor de IA não usa o conteúdo para treinar os seus modelos e o mantém só pelo prazo limitado previsto
                nos termos comerciais dele.
              </li>
              <li>
                Por envolver um fornecedor fora do Brasil, há transferência internacional de dados, feita com base no art. 33
                da LGPD e só quando você aciona a importação. Se preferir não usar, é só cadastrar as compras à mão.
              </li>
            </ul>
          </Secao>

          <Secao titulo="Para que usamos">
            <ul className="list-disc space-y-1 pl-5">
              <li>Mostrar o seu orçamento, saldos, faturas e gráficos - o motivo de existir do sistema (execução do contrato).</li>
              <li>
                Mandar e-mails necessários ao serviço: confirmação do cadastro e troca de senha. Não mandamos propaganda.
              </li>
              <li>Liberar e controlar o período do plano pago.</li>
              <li>Manter o sistema seguro e corrigir problemas (legítimo interesse).</li>
            </ul>
            <p className="mt-2">Não vendemos, alugamos nem compartilhamos os seus dados para publicidade.</p>
          </Secao>

          <Secao titulo="Com quem os dados passam">
            <p>Só com fornecedores necessários para o sistema funcionar, que tratam os dados em nosso nome:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>o servidor onde o sistema e o banco de dados ficam hospedados;</li>
              <li>o serviço de envio de e-mail (confirmação de cadastro e troca de senha);</li>
              <li>o serviço de inteligência artificial, apenas quando você importa uma fatura (ver acima).</li>
            </ul>
            <p className="mt-2">Também podemos ter de entregar dados a autoridades, quando a lei ou uma ordem judicial exigir.</p>
          </Secao>

          <Secao titulo="Segurança e por quanto tempo">
            <p>
              A conexão é sempre criptografada (HTTPS), a senha é guardada cifrada e cada pessoa só vê os próprios dados.
              Guardamos os dados enquanto a sua conta existir. Quando você pede a exclusão da conta, ela e tudo o que foi
              lançado são apagados de vez, exceto o que a lei obrigue a manter.
            </p>
          </Secao>

          <Secao titulo="Seus direitos">
            <p>
              Você pode pedir a qualquer momento: confirmação de que tratamos os seus dados, acesso a eles, correção, cópia
              (portabilidade), exclusão da conta e de tudo o que foi lançado, e informações sobre com quem eles são
              compartilhados. A senha você mesmo troca na tela da sua conta (clicando no seu nome, no topo).
            </p>
            <p className="mt-2">
              Para os demais pedidos, fale com a Romtech pelo{" "}
              <a
                href={`https://wa.me/${WHATSAPP}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-600 hover:underline"
              >
                WhatsApp
              </a>{" "}
              usando o e-mail da sua conta. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
            </p>
          </Secao>

          <Secao titulo="Mudanças nesta política">
            <p>
              Se esta política mudar, a data no topo é atualizada. Mudanças importantes serão avisadas dentro do sistema.
            </p>
          </Secao>
        </div>

        <p className="mt-10 text-center text-sm">
          <Link href="/login" className="font-medium text-blue-600 hover:underline">
            Voltar ao {NOME_PRODUTO}
          </Link>
        </p>
      </article>
    </main>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold text-slate-900">{titulo}</h2>
      {children}
    </section>
  );
}
