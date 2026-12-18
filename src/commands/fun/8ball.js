// 🎱 8ball da Togi — entende o TIPO da pergunta e responde de acordo:
// sim/não, "A ou B", quem, quando (futuro e passado), quanto, onde,
// por que, como e "o que vai acontecer". A mesma pessoa fazendo a mesma
// pergunta no mesmo dia recebe a mesma resposta (a bola não muda de ideia).

const SIM = [
  'Sim, com toda certeza.', 'Sim. E no fundo você já sabia.', 'Pode apostar que sim.', 'Sim, e vai ser melhor do que você imagina.',
  'É claro que sim.', 'Sim! Os astros estão do seu lado hoje.', 'Sim, mas não conta pra ninguém.', 'Sim, sem sombra de dúvida.',
  'As cartas dizem sim.', 'Sim. Pode comemorar.', 'Sim, e mais rápido do que você pensa.', 'Com certeza absoluta: sim.',
  'Sim. A bola tá até brilhando.', 'Sim, escreve isso aí.', 'Sim, e vai ter gente com inveja.', 'Tudo indica que sim.',
  'Sim, o universo já assinou embaixo.', 'Sim. Nem precisava perguntar.', 'Óbvio que sim.', 'Sim, e você vai lembrar desse dia.',
  'Sim, pode confiar na bola.', 'Os sinais são claros: sim.', 'Sim, mas vai dar um trabalhinho.', 'Sim! Finalmente uma pergunta fácil.',
  'Sim, 100%. Pode printar.', 'Sim, e não tem como dar errado.', 'Sim, mas só depois que você parar de ansiedade.', 'Sim, tá escrito nas estrelas.',
  'Sim. A resposta veio antes de você terminar de digitar.', 'Sim, e alguém vai te agradecer por isso.', 'Sim, sim e sim.', 'Vejo um sim bem grande no seu futuro.',
  'Sim, confia no processo.', 'Sim, mas guarda segredo até acontecer.', 'Positivo e operante: sim.', 'Sim. A bola nunca teve tanta certeza.',
  'Sim, e vai vir com bônus.', 'Pelo que eu tô vendo aqui… sim!', 'Sim, mesmo que pareça difícil agora.', 'Sim. Pode ir sem medo.'
];

const NAO = [
  'Não.', 'Não, nem pensar.', 'Definitivamente não.', 'Não, e é melhor assim.', 'Não. Pode tirar o cavalinho da chuva.',
  'Nem nos seus melhores sonhos.', 'Não, e a bola até riu da pergunta.', 'Não. Os astros disseram "kkkkk".', 'Esquece, a resposta é não.',
  'Não, mas a intenção foi bonita.', 'Não. Próxima pergunta.', 'As cartas dizem não.', 'Não, e sinto muito por isso.',
  'Nem a pau.', 'Não, nem se o mundo acabar amanhã.', 'Não. A bola ficou até preta de vergonha.', 'Não, mas não desiste da vida por isso.',
  'Minhas fontes dizem que não.', 'Não. E nem insiste.', 'A resposta é um não bem redondo.', 'Não, nem com reza brava.',
  'Não. O universo bloqueou essa possibilidade.', 'Não, e você sabia disso antes de perguntar.', 'Não. Desculpa ser sincera.', 'Não, mas valeu a tentativa.',
  'Negativo.', 'Não, nem em outra vida.', 'Não, e tá tudo bem.', 'Hoje não. Amanhã também não.', 'Não, nem que a vaca tussa.',
  'Não. A bola tem certeza absoluta.', 'Não, e é melhor nem perguntar de novo.', 'Vejo um não gigante aqui.', 'Não, as estrelas estão de folga pra você.',
  'Não, mas um dia quem sabe… não, nem um dia.', 'Não. Tô até com pena.', 'Não, isso não vai rolar.', 'Não. Pode chorar, eu espero.'
];

const TALVEZ = [
  'Talvez… depende só de você.', 'Hmm, ainda não está definido.', 'Pode ser que sim, pode ser que não.', 'As chances estão meio a meio.',
  'O futuro ainda está decidindo isso.', 'Talvez, se você fizer a sua parte.', 'Tá nublado aqui, não consigo ver direito.', 'Quase sim, mas falta alguma coisa.',
  'Depende de uma escolha que você ainda vai fazer.', 'Talvez, mas não do jeito que você imagina.', 'Os astros estão discutindo isso agora.', 'Tem chance, mas não conta com isso.',
  'Talvez sim, mas vai demorar.', 'Vejo um "talvez" com cara de "sim".', 'Vejo um "talvez" com cara de "não".', 'A resposta muda se você mudar de atitude.',
  'Isso tá nas suas mãos, não nas minhas.', 'Quem sabe… a bola tá em dúvida.', 'Hmm, é complicado. Muito complicado.', 'Pode acontecer, mas não força.',
  'É possível, mas não é provável.', 'É provável, mas não é garantido.', 'Talvez. Pergunta de novo amanhã que eu vejo melhor.', 'Só o tempo vai dizer.'
];

const SIM_PASSADO = [
  'Sim, aconteceu. E você sabe disso.', 'Sim. A bola viu tudo.', 'Aconteceu sim, e não foi pouco.', 'Sim, e tem testemunha.',
  'Sim. Tá registrado nos astros.', 'Sim, e foi bem pior do que você pensa.', 'Sim, e quem fez sabe muito bem.', 'Aconteceu. Não adianta negar.',
  'Sim, e já faz um tempinho.', 'Sim, e foi num dia que você nem desconfia.', 'Sim. O passado não mente.', 'Sim, e alguém tá escondendo isso.',
  'Sim. Eu lembro como se fosse ontem.', 'Sim, e a bola tem print.', 'Com certeza aconteceu.', 'Sim, e mais de uma vez.'
];

const NAO_PASSADO = [
  'Não, isso nunca aconteceu.', 'Não. É fofoca, pode ignorar.', 'Não aconteceu. Inventaram isso.', 'Não, a bola viu tudo e não teve nada disso.',
  'Não. O passado está limpo.', 'Não, e quem falou isso mentiu.', 'Nunca aconteceu, pode ficar em paz.', 'Não. Foi tudo coisa da sua cabeça.',
  'Não, mas quase aconteceu.', 'Não. Foi só um mal-entendido.', 'Não, e eu teria visto.', 'Não. Pode confiar na bola.',
  'Não aconteceu… dessa vez.', 'Não. Isso é lenda urbana.'
];

const QUANDO_FUTURO = [
  'Hoje ainda.', 'Amanhã.', 'Depois de amanhã.', 'Daqui a {n} dias.', 'Daqui a {n} semanas.', 'Daqui a {n} meses.', 'Em {mes}.',
  'Em {mes} de {ano}.', 'No próximo fim de semana.', 'Numa sexta-feira à noite.', 'Quando você menos esperar.', 'Quando você parar de procurar.',
  'Antes do fim do ano.', 'No começo do ano que vem.', 'Daqui a {n} anos.', 'Mais cedo do que você imagina.', 'Na semana que vem.',
  'Numa segunda-feira, infelizmente.', 'Às {hora}h de um dia qualquer.', 'Assim que você mandar a primeira mensagem.', 'Logo depois do seu próximo aniversário.',
  'Quando o Brasil ganhar o hexa.', 'Nunca. Desculpa.', 'No mesmo dia em que você desistir de esperar.', 'Daqui a pouquinho, fica esperto.',
  'Quando a lua estiver cheia.', 'Em {ano}, pode anotar.', 'Num domingo chuvoso.', 'Bem antes do que você teme.', 'Na hora certa, nem antes nem depois.'
];

const QUANDO_PASSADO = [
  'Ontem.', 'Anteontem.', 'Há {n} dias.', 'Há {n} semanas.', 'Há {n} meses.', 'Há {n} anos.', 'Em {mes} do ano passado.',
  'Numa madrugada, às {hora}h.', 'Semana passada, quando você nem estava prestando atenção.', 'Faz tanto tempo que nem você lembra.',
  'No dia em que você achou que ninguém estava vendo.', 'Num domingo à tarde.', 'Bem antes de você descobrir.', 'Mês passado.',
  'Logo depois daquela briga.', 'Mais recente do que você imagina.'
];

const ONDE = [
  'Mais perto do que você imagina.', 'Na casa de alguém desse grupo.', 'Embaixo da cama.', 'Na cozinha, como sempre.', 'No último lugar que você olhou.',
  'Bem na sua frente.', 'No fundo da mochila.', 'Na praia.', 'No shopping.', 'Na escola/trabalho.', 'Numa festa.', 'No sofá da sala.',
  'Atrás da geladeira.', 'Do outro lado da cidade.', 'Em outro estado.', 'No exterior, chique demais.', 'No banheiro (não pergunta).',
  'Na casa da sua vó.', 'Dentro do seu coração 🥺', 'No seu celular, nas conversas arquivadas.', 'Na padaria da esquina.', 'Num lugar que começa com a letra {letra}.',
  'No mesmo lugar de sempre.', 'Onde tudo começou.', 'No Nordeste.', 'No interior.', 'Na rua de trás.', 'Num rolê que você ainda nem foi.'
];

const PORQUE = [
  'Porque o universo quis assim.', 'Porque alguém aqui não sabe guardar segredo.', 'Porque você deixou pra última hora.', 'Por causa do signo, com certeza.',
  'Porque era pra ser.', 'Porque tem gente com inveja.', 'Porque Mercúrio está retrógrado.', 'Porque você não ouviu o conselho que te deram.',
  'Porque o destino tem senso de humor.', 'Porque sim. A bola não precisa explicar.', 'Porque você mereceu (pro bem ou pro mal).', 'Por amor. Sempre é por amor.',
  'Por falta de atenção.', 'Porque alguém falou demais.', 'Porque você pensa demais.', 'Por dinheiro, como quase tudo.', 'Porque faltou coragem.',
  'Porque a internet caiu na hora errada.', 'Porque é a vida, meu bem.', 'Porque tinha que te ensinar alguma coisa.', 'Por ciúmes.',
  'Porque você confiou na pessoa errada.', 'Porque as estrelas se desalinharam naquele dia.', 'Por preguiça, sejamos sinceros.', 'Porque o grupo inteiro torceu contra.',
  'Porque alguém aqui orou muito.', 'Porque a sorte resolveu tirar férias.', 'Por um motivo que você vai descobrir em breve.'
];

const COMO = [
  'Com calma e paciência.', 'Do jeito mais difícil, infelizmente.', 'Falando a verdade.', 'Mandando aquela mensagem que você tá enrolando.', 'Sem contar pra ninguém antes.',
  'Com muito café.', 'Fingindo que não liga.', 'Pedindo ajuda pra quem entende.', 'Acordando mais cedo.', 'Com coragem e um pouco de loucura.',
  'Do jeito que a sua intuição tá mandando.', 'Parando de procrastinar.', 'Com um plano bem feito.', 'Com dinheiro, sejamos realistas.', 'Com jeitinho brasileiro.',
  'Indo direto ao ponto.', 'Sendo você mesmo.', 'Com estratégia e zero drama.', 'Esperando a poeira baixar primeiro.', 'Do jeito que ninguém espera.',
  'Fazendo o contrário do que você fez da última vez.', 'Começando hoje, não segunda.', 'Ouvindo mais e falando menos.'
];

const O_QUE = [
  'Uma surpresa boa está chegando.', 'Alguém vai te mandar mensagem do nada.', 'Uma notícia inesperada.', 'Uma oportunidade que você não pode deixar passar.',
  'Uma confusão, mas você vai sair por cima.', 'Dinheiro entrando (pouco, mas entrando).', 'Um novo crush.', 'Uma briga boba que vai virar risada.',
  'Alguém do passado vai voltar.', 'Uma conquista que você vai querer postar.', 'Um convite pra um rolê.', 'Uma fofoca quente envolvendo esse grupo.',
  'Um susto, mas passa rápido.', 'Uma mudança grande na sua rotina.', 'Um presente.', 'Uma decepção pequena, seguida de algo bem melhor.', 'Uma viagem.',
  'Você vai descobrir um segredo.', 'Muita sorte nos próximos dias.', 'Uma semana daquelas, se prepara.', 'Alguém vai pedir desculpas pra você.',
  'Uma ideia genial às 3 da manhã.', 'Você vai rir muito com alguém daqui.', 'Uma reviravolta digna de novela.'
];

const QUEM = [
  'Foi {p}. A bola tem certeza.', '{p}, sem dúvida.', 'Tudo aponta para {p}.', '{p}… e acha que ninguém percebeu.', 'Os astros apontam pra {p}.',
  'É {p}. Pode cobrar.', '{p}, e não adianta negar.', 'Eu não queria expor, mas é {p}.', '{p}. A bola viu tudo.', 'Só pode ser {p}.',
  '{p}, com 99% de certeza.', 'Investiguei aqui e deu {p}.', 'Hmm… {p}. Tá com cara de culpado(a).'
];

const ESCOLHA = [
  '{x}, sem pensar duas vezes.', 'Com certeza {x}.', 'A bola escolhe: {x}.', '{x}. A outra opção nem chegou perto.', 'Vai de {x} e não se arrepende.',
  '{x}! Que pergunta fácil.', 'Os astros votaram em {x}.', '{x}, mas foi por pouco.', 'Nem precisa pensar: {x}.', '{x}. Confia.',
  'Eu iria de {x}.', '{x} — e quem discordar tá errado.'
];

const QUANTO = [
  '{n}.', 'Exatamente {n}.', 'Uns {n}, mais ou menos.', 'Mais de {n}, com certeza.', '{n}, e nem um a mais.', 'Pelo menos {n}.', 'Perto de {n}.'
];

const SUSPENSE = [
  '🔮 A bola girou…', '🌀 Consultando os astros…', '✨ A névoa se abriu…', '🌙 Olhei no futuro…', '🎱 A bola tremeu…',
  '👁️ Eu vi tudo…', '🃏 Embaralhei as cartas…', '🔭 Olhei as estrelas…'
];

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const repeated = new Map(); // pergunta do dia -> vezes perguntada

function normalize(text) {
  return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9@?\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Gerador "aleatório" com semente: mesma pergunta = mesma resposta no dia.
function seededRandom(seedText) {
  let h = 2166136261;
  for (const ch of seedText) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => {
    h += 0x6D2B79F5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PASSADO = /\b(ontem|anteontem|ja|foi|fui|fiz|fez|fizeram|aconteceu|era|tinha|teve|tive|passad[oa]|antes|traiu|ficou|ficaram|pegou|beijou|roubou|mentiu|quebrou|sabia|comeu|disse|falou|viu|gostava|namorou|terminou|morreu|nasceu)\b/;

export function detectType(question) {
  const q = normalize(question);
  const choice = question.match(/^(.+?)\s+ou\s+(.+?)\??$/i);
  if (choice && !/^(sim|nao)\b/.test(normalize(choice[2]))) return 'escolha';
  if (/^(quem|qual (pessoa|membro)|de quem)\b/.test(q)) return 'quem';
  if (/^(quando|que dia|que horas|em que (ano|mes|dia))\b/.test(q)) return 'quando';
  if (/^(quantos|quantas|quanto|qual a (chance|porcentagem|probabilidade)|que porcentagem)\b/.test(q) || /\b(porcentagem|por cento|%)\b/.test(q)) return 'quanto';
  if (/^(onde|aonde|em que lugar|pra onde)\b/.test(q)) return 'onde';
  if (/^(por que|porque|pq|por qual motivo|qual o motivo)\b/.test(q)) return 'porque';
  if (/^(como)\b/.test(q)) return 'como';
  if (/^(o que|oque|q que|que que)\b.*\b(vai|acontecer|futuro|espera|reserva)\b/.test(q)) return 'oque';
  return 'simnao';
}

function fill(template, rnd, extra = {}) {
  const now = new Date();
  const values = {
    n: String(2 + Math.floor(rnd() * 9)),
    mes: MESES[Math.floor(rnd() * 12)],
    ano: String(now.getFullYear() + 1 + Math.floor(rnd() * 4)),
    hora: String(Math.floor(rnd() * 24)).padStart(2, '0'),
    letra: 'ABCDEFGJLMPRST'[Math.floor(rnd() * 14)],
    ...extra
  };
  return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
}

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

function bar(percent) {
  const full = Math.round(percent / 10);
  return `${'▰'.repeat(full)}${'▱'.repeat(10 - full)} ${percent}%`;
}

async function pickPerson({ sock, chat, isGroup, sender, mentioned }, rnd) {
  if (mentioned.length) return pick(mentioned, rnd);
  if (isGroup || String(chat).endsWith('@g.us')) {
    try {
      const metadata = await sock.groupMetadata(chat);
      const ids = (metadata.participants || []).map(p => p.id).filter(Boolean);
      if (ids.length) return pick(ids, rnd);
    } catch {}
  }
  return sender;
}

export async function answerQuestion(question, ctx, rnd) {
  const type = detectType(question);
  const past = PASSADO.test(normalize(question));
  const mentions = [];
  let answer;
  let extra = '';

  if (type === 'escolha') {
    const [, a, b] = question.match(/^(.+?)\s+ou\s+(.+?)\??$/i);
    const options = `${a},${b}`.split(/\s*,\s*|\s+ou\s+/i)
      .map(item => item.replace(/^(eu\s+)?(prefiro|escolho|vou de|vou|devo|melhor|qual)\s+/i, '').replace(/\?+$/, '').trim())
      .filter(Boolean);
    answer = fill(pick(ESCOLHA, rnd), rnd, { x: pick(options, rnd) });
  } else if (type === 'quem') {
    const person = await pickPerson(ctx, rnd);
    mentions.push(person);
    answer = fill(pick(QUEM, rnd), rnd, { p: `@${String(person).split('@')[0]}` });
  } else if (type === 'quando') {
    answer = fill(pick(past ? QUANDO_PASSADO : QUANDO_FUTURO, rnd), rnd);
  } else if (type === 'quanto') {
    const q = normalize(question);
    const percent = /chance|porcentagem|probabilidade|por cento|%/.test(q);
    if (percent) {
      const value = Math.floor(rnd() * 101);
      answer = `${value}%.`;
      extra = `\n📊 ${bar(value)}`;
    } else {
      const scale = /\b(anos|idade)\b/.test(q) ? 60 : /\b(reais|dinheiro|r\$|grana)\b/.test(q) ? 5000 : /\b(filhos|namorad|ex|crush)\b/.test(q) ? 7 : 30;
      answer = fill(pick(QUANTO, rnd), rnd, { n: String(1 + Math.floor(rnd() * scale)) });
    }
  } else if (type === 'onde') {
    answer = fill(pick(ONDE, rnd), rnd);
  } else if (type === 'porque') {
    answer = pick(PORQUE, rnd);
  } else if (type === 'como') {
    answer = pick(COMO, rnd);
  } else if (type === 'oque') {
    answer = pick(O_QUE, rnd);
  } else {
    // sim / não / talvez com nível de certeza
    const roll = rnd();
    const kind = roll < 0.42 ? 'sim' : roll < 0.84 ? 'nao' : 'talvez';
    const list = kind === 'talvez' ? TALVEZ : kind === 'sim' ? (past ? SIM_PASSADO : SIM) : (past ? NAO_PASSADO : NAO);
    answer = pick(list, rnd);
    const certainty = kind === 'talvez' ? 35 + Math.floor(rnd() * 31) : 70 + Math.floor(rnd() * 31);
    extra = `\n📊 Certeza: ${bar(certainty)}`;
    // pergunta citando alguém: a bola comenta a pessoa
    if (ctx.mentioned.length) mentions.push(...ctx.mentioned);
  }

  answer = answer.charAt(0).toUpperCase() + answer.slice(1);
  return { type, answer, extra, mentions };
}

export default {
  name: '8ball',
  aliases: ['bola8', '8bal', 'bola'],
  category: 'diversao',
  description: 'A bola mágica responde qualquer pergunta: sim/não, quem, quando, onde, quanto, por que, A ou B…',
  async execute({ sock, chat, message, sender, isGroup, args, reply }) {
    const question = args.join(' ').replace(/\s+/g, ' ').trim();
    if (!question) {
      return reply(
        '🎱 *Faça uma pergunta para a bola mágica!*\n\n' +
        'Exemplos:\n' +
        '• *.8ball vou passar na prova?*\n' +
        '• *.8ball quem é o mais chato do grupo?*\n' +
        '• *.8ball quando eu vou namorar?*\n' +
        '• *.8ball pizza ou hambúrguer?*\n' +
        '• *.8ball qual a chance de eu ficar rico?*\n' +
        '• *.8ball onde eu deixei meu fone?*\n' +
        '• *.8ball por que ninguém me responde?*\n' +
        '• *.8ball o que vai acontecer amanhã?*'
      );
    }

    const mentioned = message?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    const day = new Date().toISOString().slice(0, 10);
    const key = `${day}|${sender}|${normalize(question).replace(/\?+$/, '')}`;
    const rnd = seededRandom(key);
    const { answer, extra, mentions } = await answerQuestion(question, { sock, chat, isGroup, sender, mentioned }, rnd);

    const times = (repeated.get(key) || 0) + 1;
    repeated.set(key, times);
    if (repeated.size > 2000) repeated.delete(repeated.keys().next().value);
    const again = times === 2 ? '\n\n😒 _Você já perguntou isso hoje. A bola não muda de ideia._'
      : times >= 3 ? '\n\n🙄 _Perguntar de novo não vai mudar a resposta._' : '';

    const suspense = pick(SUSPENSE, seededRandom(`${key}|s${times}`));
    const text = `╭━━━〔 🎱 𝟾𝙱𝙰𝙻𝙻 • 𝚃𝙾𝙶𝙸 〕━━━╮\n\n` +
      `❓ *${question}*\n\n` +
      `${suspense}\n\n` +
      `🎱 *${answer}*${extra}${again}\n\n` +
      `╰━━━━━━━━━━━━━━━━━━━━━━╯`;

    return reply(text, mentions.length ? { mentions } : undefined);
  }
};
