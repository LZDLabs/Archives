// Assuntos do 8ball: cada um tem um "re" (testado na pergunta sem acento e
// minúscula) e listas de resposta por tipo de pergunta. Tipo que faltar usa
// as respostas gerais. "zoa" = zoeira que às vezes vem no fim da resposta.
// Placeholders: {n} número pequeno, {mes}, {ano}, {hora}, {letra},
// {velho} idade de velhinho, {grana} valor em reais.

export const TOPICS = [
  {
    id: 'morte',
    re: /\b(morr\w*|morte|falec\w*|bater as botas|enterr\w*|caixao|velorio|partir dessa)\b/,
    sim: ['Sim, mas só lá pelos {velho} anos, velhinho(a) e reclamando do barulho.', 'Sim, todo mundo vai… mas você vai demorar tanto que vai cansar de esperar.', 'Sim, de vergonha, quando lerem suas mensagens antigas.', 'Sim, de rir, com esse grupo.'],
    nao: ['Não. Vaso ruim não quebra.', 'Não, você vai viver mais que a sua bateria do celular.', 'Não tão cedo. Pode guardar o drama.', 'Não. O inferno ainda não tá preparado pra você.', 'Não, vai ficar aqui enchendo o saco por muito tempo.'],
    quando: ['Com {velho} anos, dormindo, depois de um almoço de domingo.', 'Daqui a uns {velho} anos. Pode relaxar.', 'Só depois de ver seus bisnetos brigando no grupo da família.', 'Quando o grupo ficar em silêncio por 1 dia (ou seja, nunca).', 'Bem velhinho(a), de tanto rir de meme.'],
    como: ['De velhice, com {velho} anos, rico(a) e cercado(a) de netos.', 'Dormindo, depois de um feijão.', 'De rir, lendo esse grupo.', 'De vergonha alheia, vendo seus stories antigos.'],
    onde: ['Na sua caminha, bem velhinho(a).', 'No sofá, assistindo novela com {velho} anos.', 'Num lugar bem longe, daqui a muitas décadas.'],
    porque: ['Porque ninguém é eterno, nem o Silvio Santos foi.', 'Porque todo mundo vai um dia, mas o seu dia tá longe.'],
    quanto: { scale: [80, 120], list: ['Você vai viver até os {n} anos.', 'Uns {n} anos de vida, no mínimo.'] },
    zoa: ['Calma, primeiro termina de pagar o que você deve.', 'Antes disso você ainda vai passar muita vergonha.', 'Relaxa, nem a morte aguenta você agora.']
  },
  {
    id: 'traicao',
    re: /\b(trai\w*|chifr\w*|corn[oa]s?|galh\w*|me engan\w*|pul\w* a cerca|infiel)\b/,
    sim: ['Sim, e o chifre já tá batendo no teto.', 'Sim. Abaixa a cabeça pra passar na porta.', 'Sim, e com alguém que você conhece.', 'Sim, mas quem traiu acha que ninguém sabe.', 'Infelizmente sim. 🦌'],
    nao: ['Não, pode dormir em paz.', 'Não. Isso é só ciúmes seu.', 'Não, a pessoa é fiel (até demais).', 'Não, ninguém tem tempo pra isso não.', 'Não. Larga o celular dela/dele.'],
    simPassado: ['Traiu sim, e foi num dia que você estava em casa.', 'Sim, e a bola tem os prints.', 'Sim, e mais de uma vez.', 'Sim. Todo mundo sabia, menos você.'],
    naoPassado: ['Não traiu. Foi só fofoca de grupo.', 'Não, pode parar de investigar.', 'Não. Você que inventou isso na sua cabeça.'],
    quando: ['Na sexta-feira, quando você disse que ia dormir cedo.', 'Quando você menos desconfiar.', 'Nunca, pode ficar tranquilo(a).', 'No dia do rolê que você não foi.'],
    quanto: { scale: [0, 9], list: ['{n} chifres. Já dá pra montar um cabide.', 'Uns {n}, mais ou menos.'] },
    zoa: ['Já pode trabalhar de cabide. 🦌', 'Abaixa ao passar pela porta.', 'O chifre tá dando sinal de Wi-Fi.']
  },
  {
    id: 'amor',
    re: /\b(namor\w*|casar|casament\w*|cas\w* comigo|crush|beij\w*|ficar com|fico com|ficante|me ama|amor|apaixon\w*|gost\w* de mim|volta\w* comigo|voltar com|\bex\b|solteir\w*|alma gemea|par romantico|pegar alguem|pegar ningu\w*|ser feliz no amor|noiv\w*|marido|esposa)\b/,
    sim: ['Sim, e vai ser mais rápido que figurinha no grupo.', 'Sim! Já pode ir treinando o beijo no espelho.', 'Sim, e a pessoa também tá pensando em você agora.', 'Sim, mas toma um banho antes.', 'Sim, o cupido já mirou.', 'Sim, e vai ser com alguém desse grupo. 👀', 'Sim, mas só se você parar de mandar "oi sumida".', 'Sim. Prepara o coração.'],
    nao: ['Não, nem o Tinder te quer.', 'Não. Seu crush te vê como amigo(a), aceita.', 'Não, o cupido errou a flecha e acertou outra pessoa.', 'Não. Foca nos estudos.', 'Não, nem com simpatia de Santo Antônio.', 'Não, a pessoa já te deixou no visto 3 vezes.', 'Não, mas a solteirice combina com você.', 'Não. O amor tá de férias pra você.'],
    simPassado: ['Sim, e a pessoa até hoje lembra.', 'Sim, e foi mais bonito do que você admite.'],
    naoPassado: ['Não. Foi tudo na sua imaginação.', 'Não, a pessoa só estava sendo educada.'],
    quando: ['Daqui a {n} meses, num rolê que você quase não foi.', 'No próximo verão.', 'Quando você parar de stalkear o ex.', 'Em {mes}, pode anotar.', 'Quando você aprender a responder mensagem em menos de 3 dias.', 'Num sábado à noite, depois de um "boa noite" que virou conversa.', 'Quando você sair de casa, porque pelo celular não vai.', 'Em {ano}, já com aliança.'],
    quanto: { scale: [0, 7], list: ['{n} namoros pela frente.', '{n}, e um deles vai te dar trabalho.', 'Uns {n}. Mas só 1 vale a pena.'] },
    onde: ['Numa festa de aniversário.', 'Na escola/faculdade/trabalho, alguém que você já conhece.', 'Nesse grupo mesmo. 👀', 'Num show.', 'Na fila do mercado.', 'Num aplicativo, mas não é no Tinder.'],
    como: ['Mandando mensagem primeiro, sem medo.', 'Parando de mandar só figurinha.', 'Chamando pra comer alguma coisa.', 'Sendo você, mas com perfume.', 'Com uma cantada ruim que vai funcionar por pena.'],
    porque: ['Porque você demora 3 dias pra responder.', 'Porque você só manda "kkkk".', 'Porque a pessoa ainda não percebeu que você existe.', 'Porque o amor certo ainda está a caminho.'],
    zoa: ['Mas primeiro arruma esse cabelo.', 'Só não manda áudio de 5 minutos.', 'Treina o beijo na mão primeiro.', 'Para de mandar "oi sumida", pelo amor.', 'Se a pessoa responder "kkk", já era.']
  },
  {
    id: 'dinheiro',
    re: /\b(ric[oa]s?|dinheiro|grana|milion\w*|bilion\w*|pix|salario|aumento|loteria|mega ?sena|bet\w*|apost\w*|heranca|pobre|divida|pagar|caro|comprar|iphone|carro|casa propria|investi\w*|bitcoin|cripto|tigrinho)\b/,
    sim: ['Sim, mas vai gastar tudo em besteira.', 'Sim! Já pode escolher a cor da Lamborghini.', 'Sim, mas não vai emprestar pra ninguém do grupo.', 'Sim, o pix tá vindo.', 'Sim, e vai lembrar dos amigos (mentira, não vai).', 'Sim, mas só depois de muito trabalho.'],
    nao: ['Não. Seu saldo tá rindo de você.', 'Não, nem o tigrinho te salva.', 'Não. Continua no miojo.', 'Não, seu dinheiro tem medo de você.', 'Não, e para de apostar.', 'Não. Seu cartão já pediu socorro.', 'Não, nem se achar R$ 50 na calça.'],
    quando: ['Daqui a {n} anos, depois de muito boleto.', 'No dia que você parar de gastar com besteira.', 'Quando cair um pix misterioso.', 'Em {ano}.', 'Nunca, se continuar no tigrinho.', 'No próximo dia 5, mas vai embora no dia 6.'],
    quanto: { scale: [10, 9000], money: true, list: ['R$ {grana}.', 'Uns R$ {grana}, e vai gastar metade em lanche.', 'R$ {grana}, nem um centavo a mais.'] },
    como: ['Trabalhando, infelizmente.', 'Parando de comprar besteira no Shopee.', 'Vendendo bala no farol com estratégia.', 'Não apostando nunca mais.', 'Casando com alguém rico.'],
    onde: ['No bolso da calça que você não usa faz tempo.', 'Na conta de outra pessoa.', 'Embaixo do colchão da sua vó.'],
    zoa: ['Mas primeiro paga o que você deve pro grupo.', 'Pobre e iludido(a), que combo.', 'Seu saldo é tipo sua vida amorosa: negativo.', 'Larga o tigrinho, pelo amor de Deus.']
  },
  {
    id: 'estudo',
    re: /\b(prova|provas|escola|colegio|faculdade|facul|enem|vestibular|nota|notas|passar de ano|reprov\w*|recuperacao|professor\w*|licao|dever de casa|tcc|estud\w*|boletim|matematica|portugues|aula|semestre|formar|formatura|diploma)\b/,
    sim: ['Sim, mas estuda pelo menos na véspera.', 'Sim, com nota pra mostrar pros pais.', 'Sim, raspando, mas passa.', 'Sim! O professor gosta de você (não sei por quê).', 'Sim, e vai fingir que não estudou.'],
    nao: ['Não, e você sabe que não estudou.', 'Não. Abre o caderno, pelo menos.', 'Não, nem colando.', 'Não, recuperação te espera de braços abertos.', 'Não. O professor já marcou você.'],
    quando: ['Daqui a {n} semanas, se estudar.', 'No fim do semestre, raspando.', 'Quando você largar o celular.', 'Na recuperação, provavelmente.', 'Em {ano}, com diploma na mão.'],
    quanto: { scale: [0, 10], list: ['Nota {n}.', 'Vai tirar {n}. Dá pra melhorar.', '{n}, e vai reclamar que estudou.'] },
    como: ['Estudando de verdade, não só fazendo resumo colorido.', 'Sentando perto de quem sabe.', 'Começando hoje, não na véspera.', 'Desligando o celular por 1 hora (impossível, eu sei).'],
    porque: ['Porque você estudou 10 minutos e jogou 4 horas.', 'Porque o professor não foi com a sua cara.', 'Porque a matéria era difícil mesmo.'],
    zoa: ['Abre um livro, nem que seja pra tirar foto.', 'Seu caderno tá mais limpo que o de quem desistiu.', 'Estudar na véspera não é estratégia.']
  },
  {
    id: 'trabalho',
    re: /\b(trabalh\w*|emprego|chefe|patrao|demit\w*|demiss\w*|contrat\w*|entrevista|carteira assinada|ferias|folga|servico|estagio|curriculo|promoc\w*|plantao|turno|expediente|clt)\b/,
    sim: ['Sim, infelizmente o boleto não espera.', 'Sim, e o chefe vai estar de mau humor.', 'Sim, mas vai fingir que tá trabalhando.', 'Sim, e vai chegar atrasado(a).', 'Sim! Contratado(a), parabéns.'],
    nao: ['Não, hoje é dia de descanso.', 'Não, pode dormir mais um pouco.', 'Não, o chefe esqueceu de você.', 'Não. Folga merecida.', 'Não, e ninguém vai sentir falta (brincadeira… ou não).'],
    simPassado: ['Sim, e o chefe percebeu.', 'Sim, e trabalhou mais do que ganhou.'],
    naoPassado: ['Não, matou o serviço bonito.', 'Não, fingiu que trabalhou.'],
    quando: ['Segunda-feira, como todo sofrimento.', 'Amanhã, às {hora}h.', 'Daqui a {n} dias.', 'No feriado, que é pra doer mais.', 'Quando o despertador tocar pela 5ª vez.'],
    quanto: { scale: [4, 14], list: ['{n} horas por dia.', 'Uns {n} dias seguidos sem folga.'] },
    zoa: ['Pelo menos finge que tá ocupado(a).', 'O chefe tá de olho.', 'Bater ponto e sofrer, o combo da vida adulta.']
  },
  {
    id: 'beleza',
    re: /\b(bonit\w*|feio|feia|feios|gat[oa]s?|lind\w*|gostos\w*|charmos\w*|atraente|bel[oa]|sexy|horroros\w*|aparencia|rosto|cabelo|sorriso)\b/,
    sim: ['Sim, mas só com filtro.', 'Sim! O espelho até sorri.', 'Sim, no escuro.', 'Sim, a mãe confirma.', 'Sim, e você sabe disso, convencido(a).', 'Sim, bonito(a) por dentro (e um pouco por fora).'],
    nao: ['Não, mas a personalidade compensa (um pouco).', 'Não, o espelho pediu demissão.', 'Não. A câmera frontal não mente.', 'Não, mas no escuro dá pra enganar.', 'Não, mas tem gente pior. Pouca, mas tem.'],
    quanto: { scale: [0, 10], list: ['Nota {n} de 10.', '{n}/10, e é com filtro.', '{n}. A bola foi generosa.'] },
    zoa: ['Até o filtro pediu socorro.', 'Beleza interior é muito importante, viu?', 'O espelho quer férias.']
  },
  {
    id: 'inteligencia',
    re: /\b(inteligent\w*|burr\w*|espert\w*|genio|lerd\w*|\bqi\b|sabio|idiota|tont\w*|lesad\w*|retardad\w*|esquecid\w*)\b/,
    sim: ['Sim, mas só às vezes.', 'Sim, um gênio incompreendido.', 'Sim, mas esconde muito bem.', 'Sim, nível Einstein (do paraguai).'],
    nao: ['Não, mas é esforçado(a).', 'Não. Seu único neurônio tá de férias.', 'Não, mas é bonitinho(a) tentando.', 'Não. Até o corretor do celular desistiu de você.'],
    quanto: { scale: [40, 180], list: ['QI {n}.', 'Uns {n} de QI, num dia bom.'] },
    zoa: ['Seu neurônio tá trabalhando sozinho.', 'Pensa duas vezes antes de mandar mensagem.', 'Até o Google se confunde com você.']
  },
  {
    id: 'saude',
    re: /\b(doente|gripe|saude|hospital|febre|vacina|medic\w*|dentista|engord\w*|gord\w*|emagrec\w*|dieta|academia|malh\w*|magr\w*|fitness|shape|musculos?|crescer|altura|alt[oa]|baix[oa]|ressaca|dor de)\b/,
    sim: ['Sim, mas segunda-feira você começa (de novo).', 'Sim, se largar o refrigerante.', 'Sim! O shape tá vindo.', 'Sim, toma água e confia.'],
    nao: ['Não, com essa alimentação de miojo, não.', 'Não. A academia sente sua falta.', 'Não, larga o salgadinho primeiro.', 'Não, mas você tá ótimo(a) assim (mentira).'],
    quando: ['Segunda-feira (a de 2045).', 'Daqui a {n} meses, se não desistir.', 'Quando parar de comer depois da meia-noite.', 'No verão, como sempre promete.'],
    quanto: { scale: [1, 25], list: ['{n} quilos.', 'Uns {n} quilos, mas metade é saudade.', '{n} centímetros.'] },
    zoa: ['A academia só viu você no dia da matrícula.', 'Seu shape é redondo, que também é forma.', 'Bebe água, criatura.']
  },
  {
    id: 'comida',
    re: /\b(com\w* (hoje|agora|o que)|comida|pizza|lanche|almoco|janta|jantar|fome|hamburguer|acai|churrasco|miojo|sobremesa|doce|chocolate|refri\w*|ifood|delivery|cozinh\w*|marmita|feijao|arroz)\b/,
    sim: ['Sim, e vai pedir repeteco.', 'Sim, a barriga agradece.', 'Sim! Dieta começa amanhã.', 'Sim, e não divide com ninguém.'],
    nao: ['Não, a geladeira tá vazia e você sabe.', 'Não, hoje é dia de miojo.', 'Não. O iFood te bloqueou.', 'Não, a dieta mandou lembranças.'],
    quando: ['Daqui a pouco, quando a fome bater mais forte.', 'Meia-noite, escondido(a).', 'Quando alguém pagar pra você.'],
    oque: ['Pizza. Sempre pizza.', 'Miojo, porque é o que tem.', 'Um lanche que vai pesar na consciência.', 'Arroz, feijão e ovo, o clássico.'],
    zoa: ['Depois reclama da balança.', 'Sua geladeira tem eco.', 'Come e não chama ninguém, né?']
  },
  {
    id: 'sono',
    re: /\b(dorm\w*|sono|acord\w*|cochil\w*|insonia|madrugada|cama|sonh\w*|pesadelo|soneca)\b/,
    sim: ['Sim, cedo hoje (mentira, 3 da manhã de novo).', 'Sim, que nem uma pedra.', 'Sim, e vai sonhar com o crush.', 'Sim, finalmente.'],
    nao: ['Não, vai ficar no celular até as 4.', 'Não, o TikTok não deixa.', 'Não, o grupo não para de mandar mensagem.', 'Não, e vai acordar atrasado(a).'],
    quando: ['Às {hora}h, rolando o feed.', 'Depois de "só mais um vídeo" (ou 50).', 'Quando o celular descarregar.', 'Às 3 da manhã, como sempre.'],
    zoa: ['Larga esse celular e vai dormir.', 'Sua olheira tem olheira.', 'Insônia de quem deve.']
  },
  {
    id: 'role',
    re: /\b(festa|role|rolê|balada|show|beb\w*|cerveja|bebad\w*|sair hoje|sair amanha|resenha|churras|aniversario|niver|viagem|viajar|praia|ferias|passeio)\b/,
    sim: ['Sim, e vai ser histórico.', 'Sim, mas volta cedo (mentira).', 'Sim! Prepara o look.', 'Sim, e vai ter história pra contar.', 'Sim, mas não beba demais.'],
    nao: ['Não, a mãe não deixou.', 'Não, sem dinheiro pro rolê.', 'Não, vai ficar em casa vendo stories dos outros.', 'Não, ninguém te chamou (ainda).'],
    quando: ['No próximo sábado.', 'Daqui a {n} dias.', 'Em {mes}.', 'Quando alguém pagar a gasolina.', 'Nas férias, se o dinheiro deixar.'],
    onde: ['Na praia.', 'Na casa de alguém do grupo.', 'Num lugar que ninguém vai lembrar o nome depois.', 'No mesmo bar de sempre.'],
    zoa: ['Vai beber água também, hein.', 'Não vai postar story bêbado(a).', 'O rolê promete, sua carteira não.']
  },
  {
    id: 'jogo',
    re: /\b(ganh\w*|perder (o jogo|a partida|o campeonato)|jogo|partida|free fire|\bff\b|minecraft|roblox|\blol\b|valorant|fortnite|ranked|rank|campeonato|futebol|flamengo|corinthians|palmeiras|sao paulo|vasco|gremio|santos|cruzeiro|atletico|time|copa|hexa|gol|vitoria|derrota|clutch|bot)\b/,
    sim: ['Sim, e vai mandar print pro grupo.', 'Sim! Hoje você tá on.', 'Sim, se o Wi-Fi colaborar.', 'Sim, de virada.', 'Sim, e vai zoar quem perdeu.'],
    nao: ['Não, com essa mira não.', 'Não. Seu time joga contra você.', 'Não, o lag vai te sabotar.', 'Não, vai culpar a internet de novo.', 'Não, você é o bot da partida.'],
    quando: ['Na próxima partida.', 'Quando você parar de jogar com o pé.', 'Daqui a {n} tentativas.', 'Quando o hexa vier (ou seja…).'],
    quanto: { scale: [0, 7], list: ['{n} a 0.', '{n} kills.', 'Vai perder {n} vezes antes de ganhar.'] },
    zoa: ['Sua mira é de enfeite.', 'Até o bot joga melhor.', 'Culpa a internet, é mais fácil.']
  },
  {
    id: 'amizade',
    re: /\b(amig\w*|grupo|me odeia|me odeiam|falsa|falso|fofoca|bloque\w*|visualiz\w*|vacuo|me respond\w*|briga|brigad\w*|perdo\w*|desculpa|inimig\w*|confia\w*|segredo|exposed|expor)\b/,
    sim: ['Sim, e o grupo inteiro sabe.', 'Sim, mas finge que não.', 'Sim, e tem print.', 'Sim, mas é por amor (ou não).'],
    nao: ['Não, isso é paranoia sua.', 'Não, ninguém tá pensando em você tanto assim.', 'Não, relaxa.', 'Não, o povo só tá ocupado.'],
    porque: ['Porque você manda áudio de 5 minutos.', 'Porque você deixa todo mundo no vácuo.', 'Porque alguém aqui é fofoqueiro(a).', 'Porque você contou o segredo pra pessoa errada.'],
    zoa: ['Responde as mensagens que o povo esquece de você.', 'O vácuo é seu melhor amigo.', 'Tem gente aqui falando de você no privado. 👀']
  },
  {
    id: 'familia',
    re: /\b(mae|pai|avo|irma\w*|tia|tio|primo|prima|castigo|apanh\w*|chinel\w*|cint\w*|famili\w*|deixar eu sair|me deixa)\b/,
    sim: ['Sim, e o chinelo já tá voando.', 'Sim, mas só se arrumar o quarto.', 'Sim, mas vai ouvir sermão.', 'Sim, se lavar a louça primeiro.'],
    nao: ['Não, e ainda vai ficar de castigo.', 'Não. A resposta da mãe é sempre não.', 'Não, e para de pedir.', 'Não, a louça tá te esperando.'],
    quando: ['Quando você arrumar o quarto.', 'Depois do sermão.', 'Quando ela descobrir (logo).', 'Hoje, quando chegar em casa. 😬'],
    zoa: ['A mãe já tá com o chinelo na mão.', 'Lava a louça primeiro.', 'Vai ter sermão de 40 minutos.']
  },
  {
    id: 'fama',
    re: /\b(famos\w*|viral\w*|seguidor\w*|influenc\w*|tiktok|instagram|insta|youtube|youtuber|streamer|curtid\w*|like|story|stories|post\w*|verificad\w*)\b/,
    sim: ['Sim, mas por um vídeo constrangedor.', 'Sim! Já prepara o "obrigado pelos 10 mil".', 'Sim, mas só a sua família vai curtir.', 'Sim, e vai ficar metido(a).'],
    nao: ['Não, até sua mãe tirou o like.', 'Não, o algoritmo te odeia.', 'Não, seus posts têm 3 curtidas e uma é sua.', 'Não, mas continua tentando.'],
    quando: ['Daqui a {n} meses, por um vídeo que você nem achou engraçado.', 'Quando parar de postar foto do almoço.', 'Em {ano}.'],
    quanto: { scale: [3, 99000], list: ['{n} seguidores.', '{n} curtidas (metade bot).'] },
    zoa: ['Seu story só sua tia vê.', 'O algoritmo te esconde por um motivo.', 'Posta menos foto de espelho.']
  }
];

// Zoeira geral, para quando o assunto não tem a sua.
export const ZOA = [
  'E arruma essa cara de quem não sabia.', 'Agora larga o celular.', 'A bola não erra, só às vezes.', 'Não chora, tá?',
  'Pode printar e mandar no grupo.', 'Eu não queria ser sincera, mas fui.', 'A bola tá rindo aqui.', 'Você pediu, eu falei.',
  'Agora aguenta.', 'Depois não diz que eu não avisei.', 'Que pergunta, hein?', 'Até a bola ficou com vergonha dessa pergunta.',
  'Toma um banho e pergunta de novo amanhã.', 'Vou fingir que não li essa pergunta.', 'Tá carente, né?', 'Isso é hora de perguntar isso?'
];

// "quem…": frase pronta com a pessoa sorteada.
export const QUEM_FRASE = [
  '{s}. A bola tem certeza.', '{s}, e nem adianta negar.', 'Investiguei aqui: {s}.', 'Eu não queria expor, mas… {s}.',
  'Todo mundo já sabe: {s}.', 'Sem dúvida nenhuma: {s}.', '{s}. Tá na cara.', 'Os astros confirmaram: {s}.',
  '{s}, disparado(a).', 'Rufem os tambores… 🥁 {s}!', '{s}. Pode cobrar.', 'Fiz as contas: {s}.'
];

export function findTopic(normalizedQuestion) {
  return TOPICS.find(topic => topic.re.test(normalizedQuestion)) || null;
}
