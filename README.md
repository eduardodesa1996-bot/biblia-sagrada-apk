# Bíblia Sagrada — Aplicativo Android (APK)

Aplicativo gratuito da Bíblia Sagrada para Android, feito para ler, estudar e
viver a Palavra todos os dias — com ou sem internet.

## O que o app tem

- **Bíblia completa** — os 66 livros, do Gênesis ao Apocalipse.
- **8 versões** — ARA, NAA, NVT, NTLH e VFL em português; KJV e WEB em inglês;
  LBLA em espanhol. (A NVI não está incluída: o detentor dos direitos não
  permite sua distribuição gratuita.)
- **Versículo do dia, devocional diário com oração e mensagem de motivação**,
  renovados todos os dias.
- **Destaques coloridos, versículos salvos e anotações pessoais** — tudo salvo
  no aparelho.
- **Busca em toda a Bíblia** por palavra ou trecho.
- **4 planos de leitura com progresso salvo**: a Bíblia em 1 ano, o Novo
  Testamento em 90 dias, os Evangelhos em 40 dias e Salmos e Provérbios em
  30 dias.
- **Ouvir o capítulo em voz alta** (voz do próprio aparelho, com controle de
  velocidade) e ouvir versículos.
- **Modo offline** — baixe livros inteiros no aparelho e leia sem internet.

O texto bíblico vem da API pública Bolls.life
(`https://bolls.life`) e é baixado pelo app na hora da leitura ou do
download do livro. Nenhum texto bíblico foi inventado: todo versículo
exibido vem dessa fonte.

## Como baixar o APK

1. Abra a aba **Actions** deste repositório e clique na execução mais recente
   de **Build APK** (a da branch `main`).
2. No fim da página da execução, em **Artifacts**, baixe
   `biblia-sagrada-apk` — dentro vem o arquivo `app-debug.apk`.
3. Nas **Releases** (quando houver uma versão marcada, ex.: `v1.0.0`), o APK
   também estará anexado diretamente à release, pronto para baixar.

## Como instalar no Android

1. Baixe o arquivo `app-debug.apk` no celular.
2. Toque no arquivo para instalar. O Android vai pedir para **permitir a
   instalação de fontes desconhecidas** (ou “instalar apps desconhecidos”)
   — permita apenas para o app que você está usando para abrir o arquivo
   (Chrome, WhatsApp, gerenciador de arquivos etc.).
3. Confirme a instalação e abra o app **Bíblia Sagrada**.

> Dica: este APK é a versão de distribuição direta (debug). Ele não vem da
> Play Store, por isso o Android mostra o aviso de fonte desconhecida — é o
> comportamento normal para apps instalados fora da loja.

## Aviso sobre direitos autorais — leia antes de distribuir

As traduções **ARA, NAA, NVT e NTLH têm direitos autorais** (Sociedade
Bíblica do Brasil, Mundo Cristão e outras editoras). Esta versão do app é
para **distribuição gratuita entre amigos e familiares — não é para venda**.

- Não venda este aplicativo nem cobre pelo APK.
- Não publique este app na Play Store ou em outra loja sem antes obter as
  licenças das traduções ou remover as versões com direitos autorais,
  deixando apenas versões em domínio público (como KJV e WEB).

## Para desenvolvedores — compilar em casa

Pré-requisitos: Node.js 20+, Java 17 e o Android SDK.

```bash
npm ci
npx cap sync android
python3 scripts/generate-android-assets.py   # gera ícone e splash (precisa do Pillow)
cd android
./gradlew assembleDebug
# o APK sai em android/app/build/outputs/apk/debug/app-debug.apk
```

Observações:

- Os PNGs de ícone/splash e o `gradle-wrapper.jar` **não ficam no
  repositório** (são binários). O workflow do GitHub Actions os gera
  automaticamente antes de compilar.
- O projeto usa [Capacitor](https://capacitorjs.com/) 8. O app em si vive em
  `www/` (HTML + CSS + JavaScript, sem servidor) e é empacotado para Android
  na pasta `android/` (pacote `com.eduardodesa.biblia`, versão 1.0.0).
- Toda vez que houver um push na branch `main`, o GitHub Actions compila um
  APK novo automaticamente. Ao criar uma tag `v*` (ex.: `v1.0.0`), uma
  Release é criada com o APK anexado.

## Privacidade

O app não tem conta, não envia seus dados para nenhum servidor nosso e não
mostra anúncios. Destaques, versículos salvos, anotações, progresso dos
planos e livros baixados ficam guardados apenas no seu aparelho. A leitura
da Bíblia usa a internet para buscar o texto na API Bolls.life, salvo quando
o trecho já está baixado para offline.
