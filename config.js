// Preencha com os dados do seu projeto Supabase
// (Supabase → Project Settings → API).
// Enquanto estiver vazio, o app abre em MODO DEMONSTRAÇÃO, com dados fictícios.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://bsqoiflkqnwoabkhgksm.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_6KGqaZGzwAyKMSOTQlWYqA_74P0spVw', // chave Publishable (pode ficar no app)
  NOME_UNIDADE: 'Ronda Sanitária', // aparece no topo do app e nos relatórios

  // Currais: linhas A até P, 10 currais em cada linha
  LINHAS: ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P'],
  CURRAIS_POR_LINHA: 10,

  // Motivos da aplicação (aparecem para escolher). Edite à vontade.
  // Se não estiver na lista, o usuário escolhe "Outro…" e digita.
  MOTIVOS: [
    'Pneumonia',
    'Casco',
    'Refugo de bateia leve',
    'Refugo de bateia grave',
    'Diarreia',
    'Timpanismo',
    'Tristeza parasitária',
    'Lesão',
    'Polioencefalomalácia',
    'Intoxicação',
    'Requeima',
    'Ceratoconjuntivite leve',
    'Ceratoconjuntivite grave'
  ],

  // Lista de medicações que aparece para escolher. Edite à vontade.
  // Se não estiver na lista, o usuário pode escolher "Outra…" e digitar.
  MEDICAMENTOS: [
    'AGROVET PLUS',
    'AZIUM',
    'B1',
    'B12',
    'BIO-BAC',
    'BIOXAN VALLE',
    'BLO-TROL',
    'BORGAL',
    'CATOSAL B12',
    'CLAMOXYL LA',
    'DRAXXIN',
    'FLUMAX',
    'FORMOPED',
    'HEPATOXAN',
    'IMIDOCARB LH',
    'KINETOMAX',
    'MACROSYN',
    'MERCEPTON',
    'PROBACTER',
    'ROFLIN',
    'TERRACOTRIL',
    'TERRAMICINA',
    'TREOXIN',
    'ZUPREVO'
  ],

  // Sexo e raças (usados na importação da planilha; no app vêm sozinhos dos lotes ativos)
  SEXOS: ['Macho', 'Fêmea'],
  RACAS: ['Nelore', 'Zebuíno', 'Cruzado', 'Híbrido', 'Brangus', 'Angus', 'Brahman', 'Outra'],

  // Medicações que não são em ml
  UNIDADES: { 'PROBACTER': 'g', 'BIO-BAC': 'g', 'TERRACOTRIL': 'aplicação' },

  // TRATAMENTOS PRÉ-DEFINIDOS (tabela da fazenda). Ao escolher o motivo, as medicações já entram preenchidas.
  // Cada item: opcoes = produtos que podem ser usados (o 1º já vem marcado; os outros são alternativas).
  //   fixo: dose fixa · ml + kg: dose variável (ml por kg de peso) · via: via de aplicação
  PROTOCOLOS: {
    'Pneumonia': [
      { opcoes: [{ nome: 'ROFLIN', ml: 2, kg: 15 }], via: 'Subcutânea' },
      { opcoes: [{ nome: 'FLUMAX', ml: 2, kg: 45 }], via: 'Intramuscular' }
    ],
    'Casco': [
      { opcoes: [{ nome: 'MACROSYN', ml: 1, kg: 40 }, { nome: 'DRAXXIN', ml: 1, kg: 40 }, { nome: 'ZUPREVO', ml: 1, kg: 45 }, { nome: 'AGROVET PLUS', ml: 1, kg: 20 }], via: 'Subcutânea' },
      { opcoes: [{ nome: 'AZIUM', fixo: 20, rotulo: '20 ml' }, { nome: 'AZIUM', fixo: 10, rotulo: '10 ml' }, { nome: 'FLUMAX', ml: 2, kg: 45 }], via: 'Intramuscular' }
    ],
    'Refugo de bateia leve': [
      { opcoes: [{ nome: 'PROBACTER', gramas: true }], via: 'Oral' },
      { opcoes: [{ nome: 'MERCEPTON', fixo: 50 }, { nome: 'HEPATOXAN', fixo: 50 }], via: 'Intramuscular' },
      { opcoes: [{ nome: 'CATOSAL B12', fixo: 20 }], via: 'Intramuscular' }
    ],
    'Refugo de bateia grave': [
      { opcoes: [{ nome: 'PROBACTER', gramas: true }], via: 'Oral' },
      { opcoes: [{ nome: 'MERCEPTON', fixo: 50 }, { nome: 'HEPATOXAN', fixo: 50 }], via: 'Intramuscular' },
      { opcoes: [{ nome: 'CATOSAL B12', fixo: 20 }], via: 'Intramuscular' },
      { opcoes: [{ nome: 'TERRAMICINA', ml: 1, kg: 10 }], via: 'Intramuscular' }
    ],
    'Diarreia': [
      { opcoes: [{ nome: 'PROBACTER', gramas: true }], via: 'Oral' },
      { opcoes: [{ nome: 'CLAMOXYL LA', ml: 1, kg: 10, rotulo: '1ª opção' }, { nome: 'KINETOMAX', ml: 3, kg: 40, rotulo: '2ª opção' }, { nome: 'BORGAL', ml: 1, kg: 15, rotulo: '3ª opção' }], via: 'Intramuscular' }
    ],
    'Timpanismo': [
      { opcoes: [{ nome: 'BLO-TROL', fixo: 75 }], via: 'Oral' }
    ],
    'Tristeza parasitária': [
      { opcoes: [{ nome: 'IMIDOCARB LH', ml: 2.5, kg: 100 }], via: 'Intramuscular' }
    ],
    'Lesão': [
      { opcoes: [{ nome: 'AGROVET PLUS', ml: 1, kg: 20 }], via: 'Intramuscular' },
      { opcoes: [{ nome: 'AZIUM', fixo: 10 }], via: 'Intramuscular' }
    ],
    'Polioencefalomalácia': [
      { opcoes: [{ nome: 'AZIUM', fixo: 30 }], via: 'Intramuscular' },
      { opcoes: [{ nome: 'B1', fixo: 60 }], via: 'Intramuscular' }
    ],
    'Intoxicação': [
      { opcoes: [{ nome: 'MERCEPTON', fixo: 50 }, { nome: 'HEPATOXAN', fixo: 50 }], via: 'Intramuscular' },
      { opcoes: [{ nome: 'AZIUM', fixo: 10 }], via: 'Intramuscular' }
    ],
    'Requeima': [
      { opcoes: [{ nome: 'MERCEPTON', fixo: 50 }, { nome: 'HEPATOXAN', fixo: 50 }], via: 'Intramuscular' },
      { opcoes: [{ nome: 'AZIUM', fixo: 10 }], via: 'Intramuscular' }
    ],
    'Ceratoconjuntivite leve': [
      { opcoes: [{ nome: 'TERRACOTRIL', fixo: 1 }], via: 'Spray' }
    ],
    'Ceratoconjuntivite grave': [
      { opcoes: [{ nome: 'TERRAMICINA', ml: 1, kg: 10 }], via: 'Intramuscular' }
    ]
  },
  // Avisos que aparecem junto do tratamento
  AVISOS_PROTOCOLO: { 'Polioencefalomalácia': 'Tratamento durante 3 dias.' }
};
