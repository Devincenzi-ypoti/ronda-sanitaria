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
    'Casco leve',
    'Casco grave',
    'Diarreia',
    'Tristeza parasitária',
    'Olho (ceratoconjuntivite)',
    'Preventivo (rotina)'
  ],

  // Lista de medicações que aparece para escolher. Edite à vontade.
  // Se não estiver na lista, o usuário pode escolher "Outra…" e digitar.
  MEDICAMENTOS: [
    'Ivermectina 1%',
    'Doramectina',
    'Vacina clostridiose',
    'Vitamina ADE',
    'Oxitetraciclina'
  ]
};
