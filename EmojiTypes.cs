namespace EmojiMod
{
    // A ordem aqui precisa ser a mesma ordem dos icones em EmojiIconData.cs
    internal enum EmojiType : byte
    {
        Joinha = 0,
        Apontar = 1,
        Perigo = 2,
        Interrogacao = 3,
        Scan = 4,
        Bravo = 5,
        Panico = 6,
        Palhaco = 7,
        Coracao = 8,
        Olhos = 9,
        SeisSete = 10,     // o meme 6 7: o 6 sobe enquanto o 7 desce, e depois inverte
    }

    internal static class EmojiConfig
    {
        public const int Count = 11;          // quantidade de emojis na roda
        public const int ButtonIcon = 11;     // indice do icone que abre a roda
        public const int SixIcon = 12;        // desenho do numero 6 (usado na animacao do 6 7)
        public const int SevenIcon = 13;      // desenho do numero 7

        // Tempos (segundos)
        public const float ShowTime = 3f;     // quanto tempo o emoji fica na tela
        public const float Cooldown = 1.2f;   // intervalo minimo entre emojis
        // A mao de apontar nao tem tempo: fica ate apertar a tecla de cancelar
        public const UnityEngine.KeyCode CancelKey = UnityEngine.KeyCode.X;

        // Botao que abre a roda (fica em cima do botao Usar / Matar)
        public const float ButtonOffsetY = 1.25f;
        public const float ButtonSize = 0.85f;

        // Texto "Feito por Dash" (fica no centro da roda de emojis)
        public const string CreditText = "Feito por <color=#00FFFF>Dash</color>";
        public const float CreditFontSize = 3f;    // tamanho maximo do texto (diminui sozinho para caber)
        public const float CreditWidth = 2.3f;     // espaco livre no centro da roda
        public const float CreditHeight = 0.9f;

        // Emoji 6 7: o 6 sobe enquanto o 7 desce, e depois inverte
        public const float SixSevenCycle = 0.7f;       // segundos para um ciclo completo (sobe e desce)
        public const float SixSevenAmplitude = 0.25f;  // quanto cada numero sobe e desce
        public const float SixSevenSpacing = 0.3f;     // distancia do 6 e do 7 ate o centro

        // Botao "Aperte aqui para cancelar o emoji" (aparece embaixo da tela enquanto a mao de apontar esta ativa)
        public const string CancelText = "Aperte aqui para cancelar o emoji";
        public const float CancelHeight = 0.75f;   // altura do botao (a largura e 4x a altura)
        public const float CancelY = 0.70f;        // 0 = meio da tela, 1 = borda de baixo
        public const float CancelFontSize = 3f;    // tamanho maximo do texto (diminui sozinho para caber no botao)

        // Roda de emojis (fica em volta do personagem e acompanha ele)
        public const float WheelRadius = 1.95f;
        public const float WheelIconSize = 0.9f;

        // Emojis no mapa
        public const float WorldIconSize = 0.9f;   // tamanho dos emojis normais
        public const float PointIconSize = 0.55f;  // tamanho da mao de apontar
        public const float HeadOffsetY = 0.95f;    // altura do emoji acima do personagem, ele acompanha o personagem (menor = mais perto)
        public const float PointDistance = 0.85f;  // distancia da mao de apontar ate o personagem
        public const float PointOffsetY = 0.15f;

        public const float BaseCameraSize = 3f;    // tamanho normal da camera do jogo
        public const int WorldSortingOrder = 32000;
        public const int WheelSortingOrder = 32500;

        // Rede: true = os outros jogadores (que tambem tem o mod) veem seus emojis
        public static bool SyncWithOthers = true;
        public static bool LogNetwork = true;     // anota no log cada mensagem enviada (ajuda a descobrir problemas)
        public const byte RpcId = 211;             // mensagem de emoji
        public const byte HelloId = 212;           // mensagem "eu tenho o mod" (so enviada para quem ja tem o mod ou para clientes comuns que nao sao o host)
        public const byte CancelCode = 255;        // "tipo" especial que significa cancelar o emote
    }
}
