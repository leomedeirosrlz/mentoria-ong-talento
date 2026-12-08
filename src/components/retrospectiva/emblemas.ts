// Traços do mesmo selo nas cenas e nos cartazes exportados, em um quadrado de 96 unidades.
const TRACOS: Record<string, string> = {
  carreira:
    "M17 78 Q27 49 49 43 T79 16 M30 83 Q39 60 58 54 T86 31 M12 61 Q23 39 44 31 T65 12 M62 16 L79 16 L79 33",
  pessoal:
    "M48 8 L73 49 L48 86 L24 49 Z M48 20 L55 49 L48 77 L41 49 Z M12 49 H28 M68 49 H84",
  estudos:
    "M12 22 Q31 15 48 34 Q65 15 84 22 V69 Q66 62 48 78 Q30 62 12 69 Z M48 34 V78 M21 34 Q32 33 40 41 M56 41 Q65 33 76 34",
  convivencia:
    "M8 59 Q28 22 48 56 T88 53 M8 45 Q28 8 48 42 T88 39 M8 73 Q28 36 48 70 T88 67",
  projetos:
    "M15 74 V53 H34 V34 H53 V15 H77 V39 H58 V58 H39 V77 Z M40 77 H79 M78 61 V78",
  repertorio:
    "M48 10 C72 10 83 36 61 48 C83 61 74 86 49 69 C30 87 10 67 34 49 C9 32 26 9 48 28 Z",
};
export const tracoDoPerfil = (id: string) => TRACOS[id] ?? TRACOS.repertorio;
