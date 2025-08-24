require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  REST,
  Routes,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionsBitField,
  ApplicationCommandOptionType,
  ComponentType,
} = require("discord.js");

const {
  Quiz,
  Score,
  Progress,
  Bookmark,
  Homework,
  Submission,
} = require("./models");

// Config from env
const TOKEN = process.env.DISCORD_TOKEN;
const MONGO = process.env.MONGODB_URI;
const GUILD_ID = process.env.GUILD_ID || null;
const ADMIN_ROLE_NAME = process.env.ADMIN_ROLE_NAME || "Admin";
const PROF_ROLE_NAME = process.env.PROF_ROLE_NAME || "Professeurs";
const PORT = process.env.PORT || 3000;
const QUIZ_DEFAULT_TIME = parseInt(process.env.QUIZ_DEFAULT_TIME || "30", 10);
const WRONG_PENALTY = Math.abs(
  parseInt(process.env.QUIZ_WRONG_PENALTY || "1", 10),
);
const QUIZ_RETRY_COOLDOWN = parseInt(
  process.env.QUIZ_RETRY_COOLDOWN || "0",
  10,
);
const CORRECT_REWARD_MULTIPLIER = parseFloat(
  process.env.CORRECT_REWARD_MULTIPLIER || "1.0",
);

// Validate env
if (!TOKEN || !MONGO) {
  console.error(
    "DISCORD_TOKEN et MONGODB_URI doivent être définis dans les secrets.",
  );
  process.exit(1);
}

// Connect Mongo
mongoose
  .connect(MONGO, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log("MongoDB connecté"))
  .catch((err) => {
    console.error("Erreur MongoDB:", err);
    process.exit(1);
  });

// Slash commands definition (improved)
const commands = [
  {
    name: "quiz",
    description: "Gérer et prendre des quiz",
    options: [
      {
        name: "create",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Créer un quiz (admin)",
        options: [
          {
            name: "question",
            type: ApplicationCommandOptionType.String,
            description: "Question",
            required: true,
          },
          {
            name: "opt1",
            type: ApplicationCommandOptionType.String,
            description: "Option 1",
            required: true,
          },
          {
            name: "opt2",
            type: ApplicationCommandOptionType.String,
            description: "Option 2",
            required: true,
          },
          {
            name: "opt3",
            type: ApplicationCommandOptionType.String,
            description: "Option 3",
            required: true,
          },
          {
            name: "opt4",
            type: ApplicationCommandOptionType.String,
            description: "Option 4",
            required: true,
          },
          {
            name: "correct",
            type: ApplicationCommandOptionType.Integer,
            description: "Indice correct (1-4)",
            required: true,
          },
          {
            name: "category",
            type: ApplicationCommandOptionType.String,
            description: "Catégorie (ex: py)",
            required: false,
          },
          {
            name: "points",
            type: ApplicationCommandOptionType.Integer,
            description: "Points si correct",
            required: false,
          },
          {
            name: "attempt_limit",
            type: ApplicationCommandOptionType.Integer,
            description: "Max tentatives (0 = illimité)",
            required: false,
          },
          {
            name: "retry_cooldown",
            type: ApplicationCommandOptionType.Integer,
            description: "Cooldown (s) entre tentatives",
            required: false,
          },
          {
            name: "difficulty",
            type: ApplicationCommandOptionType.String,
            description: "Difficulté",
            required: false,
            choices: [
              { name: "Facile", value: "facile" },
              { name: "Moyen", value: "moyen" },
              { name: "Difficile", value: "difficile" },
            ],
          },
          {
            name: "explanation",
            type: ApplicationCommandOptionType.String,
            description: "Explication (optionnel)",
            required: false,
          },
          {
            name: "explain_after_attempt",
            type: ApplicationCommandOptionType.Boolean,
            description: "Afficher explication seulement après tentative",
            required: false,
          },
        ],
      },
      {
        name: "list",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Lister quiz disponibles",
        options: [
          {
            name: "category",
            type: ApplicationCommandOptionType.String,
            description: "Filtrer par catégorie",
            required: false,
          },
          {
            name: "difficulty",
            type: ApplicationCommandOptionType.String,
            description: "Filtrer par difficulté",
            required: false,
            choices: [
              { name: "Facile", value: "facile" },
              { name: "Moyen", value: "moyen" },
              { name: "Difficile", value: "difficile" },
            ],
          },
          {
            name: "search",
            type: ApplicationCommandOptionType.String,
            description: "Recherche texte dans la question",
            required: false,
          },
          {
            name: "page",
            type: ApplicationCommandOptionType.Integer,
            description: "Page",
            required: false,
          },
          {
            name: "show_completed",
            type: ApplicationCommandOptionType.Boolean,
            description: "Afficher complétés",
            required: false,
          },
        ],
      },
      {
        name: "take",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Prendre un quiz par ID",
        options: [
          {
            name: "quizid",
            type: ApplicationCommandOptionType.String,
            description: "ID du quiz",
            required: true,
          },
          {
            name: "time",
            type: ApplicationCommandOptionType.Integer,
            description: "Temps (s)",
            required: false,
          },
        ],
      },
      {
        name: "bookmark",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Bookmark / unbookmark un quiz",
        options: [
          {
            name: "quizid",
            type: ApplicationCommandOptionType.String,
            description: "ID du quiz",
            required: true,
          },
        ],
      },
      {
        name: "bookmarks",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Voir tes bookmarks",
      },
      {
        name: "scoreboard",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Voir le classement",
        options: [
          {
            name: "category",
            type: ApplicationCommandOptionType.String,
            description: "Par catégorie",
            required: false,
          },
        ],
      },
      {
        name: "stats",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Voir tes stats",
      },
      {
        name: "delete",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Supprimer quiz (admin)",
        options: [
          {
            name: "quizid",
            type: ApplicationCommandOptionType.String,
            description: "ID du quiz",
            required: true,
          },
        ],
      },
    ],
  },
  {
    name: "hw",
    description: "Devoirs (création soumission correction)",
    options: [
      {
        name: "create",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Créer une tâche/devoir (prof)",
        options: [
          {
            name: "title",
            type: ApplicationCommandOptionType.String,
            description: "Titre",
            required: true,
          },
          {
            name: "description",
            type: ApplicationCommandOptionType.String,
            description: "Description",
            required: false,
          },
          {
            name: "deadline",
            type: ApplicationCommandOptionType.String,
            description: "Deadline ISO (optionnel)",
            required: false,
          },
        ],
      },
      {
        name: "submit",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Soumettre un devoir",
        options: [
          {
            name: "homeworkid",
            type: ApplicationCommandOptionType.String,
            description: "ID du devoir (depuis hw list)",
            required: true,
          },
          {
            name: "file",
            type: ApplicationCommandOptionType.Attachment,
            description: "Fichier",
            required: true,
          },
        ],
      },
      {
        name: "list",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Lister devoirs (prof)",
        options: [
          {
            name: "homeworkid",
            type: ApplicationCommandOptionType.String,
            description: "ID devoir (pour voir submissions)",
            required: false,
          },
          {
            name: "user",
            type: ApplicationCommandOptionType.User,
            description: "Filtrer par utilisateur (prof)",
            required: false,
          },
        ],
      },
      {
        name: "grade",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Noter une soumission (prof)",
        options: [
          {
            name: "submissionid",
            type: ApplicationCommandOptionType.String,
            description: "ID soumission",
            required: true,
          },
          {
            name: "grade",
            type: ApplicationCommandOptionType.String,
            description: "Note ex: 17/20",
            required: true,
          },
          {
            name: "comment",
            type: ApplicationCommandOptionType.String,
            description: "Commentaire",
            required: false,
          },
        ],
      },
      {
        name: "mysubs",
        type: ApplicationCommandOptionType.Subcommand,
        description: "Voir mes soumissions",
      },
    ],
  },
];

// register commands
async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  try {
    const appInfo = await rest.get(Routes.oauth2CurrentApplication());
    const appId = appInfo?.id || appInfo?.application?.id;
    if (!appId) throw new Error("Impossible de récupérer app id");
    if (GUILD_ID) {
      console.log("Enregistrement commands (guild) :", GUILD_ID);
      await rest.put(Routes.applicationGuildCommands(appId, GUILD_ID), {
        body: commands,
      });
    } else {
      console.log("Enregistrement global (peut prendre du temps) ...");
      await rest.put(Routes.applicationCommands(appId), { body: commands });
    }
    console.log("Commandes enregistrées.");
  } catch (err) {
    console.error("Erreur registerCommands", err);
  }
}

// helpers
function extractObjectId(input) {
  if (!input || typeof input !== "string") return input;
  const match = input.match(/[a-fA-F0-9]{24}/);
  if (match) return match[0];
  return input.replace(/^[`<"\s]+|[`>"\s]+$/g, "");
}
async function isAdmin(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionsBitField.Flags.Administrator))
    return true;
  return member.roles.cache.some((r) => r.name === ADMIN_ROLE_NAME);
}
async function isProf(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionsBitField.Flags.Administrator))
    return true;
  return member.roles.cache.some((r) => r.name === PROF_ROLE_NAME);
}
function clamp0(n) {
  return Math.max(0, Math.floor(n));
}

// colors
function diffColor(d) {
  if (!d) return "#0284c7";
  if (d === "facile") return "#22c55e";
  if (d === "moyen") return "#f59e0b";
  if (d === "difficile") return "#ef4444";
  return "#0284c7";
}

// Client
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

client.once(Events.ClientReady, async () => {
  console.log("Bot prêt:", client.user.tag);
  await registerCommands();
});

// ---------- QUIZ HANDLERS ----------

/** /quiz create (admin) */
async function handleQuizCreate(interaction) {
  if (!(await isAdmin(interaction.member)))
    return interaction.reply({
      content: "❌ Seuls les admins peuvent créer des quiz.",
      flags: 64,
    });

  const question = interaction.options.getString("question", true);
  const opts = [
    interaction.options.getString("opt1", true),
    interaction.options.getString("opt2", true),
    interaction.options.getString("opt3", true),
    interaction.options.getString("opt4", true),
  ];
  const correct = interaction.options.getInteger("correct", true);
  if (correct < 1 || correct > opts.length)
    return interaction.reply({
      content: "❌ Index correct invalide (1-4).",
      flags: 64,
    });

  const category = (
    interaction.options.getString("category") || "general"
  ).toLowerCase();
  const points = interaction.options.getInteger("points") || 5;
  const attemptLimit = (() => {
    const v = interaction.options.getInteger("attempt_limit");
    return v && v > 0 ? v : null;
  })();
  const retryCooldown =
    interaction.options.getInteger("retry_cooldown") || QUIZ_RETRY_COOLDOWN;
  const difficulty = interaction.options.getString("difficulty") || "moyen";
  const explanation = interaction.options.getString("explanation") || "";
  const explanationAfterAttempt =
    interaction.options.getBoolean("explain_after_attempt") ?? true;

  const quiz = new Quiz({
    guildId: interaction.guild.id,
    question,
    options: opts,
    correctIndex: correct - 1,
    category,
    points,
    attemptLimit,
    retryCooldown,
    difficulty,
    explanation,
    explanationAfterAttempt,
    createdBy: interaction.user.id,
  });

  await quiz.save();
  const embed = new EmbedBuilder()
    .setTitle("✅ Quiz créé")
    .setColor(diffColor(difficulty))
    .addFields(
      { name: "ID", value: `\`${quiz._id}\``, inline: true },
      { name: "Catégorie", value: String(quiz.category), inline: true },
      { name: "Points", value: `${quiz.points}`, inline: true },
      {
        name: "Tentatives max",
        value: `${quiz.attemptLimit ?? "illimité"}`,
        inline: true,
      },
    )
    .setDescription(quiz.question)
    .setTimestamp();

  if (quiz.explanation)
    embed.addFields({
      name: "Explication (configurée)",
      value: quiz.explanation.slice(0, 500) || "—",
    });

  return interaction.reply({ embeds: [embed], flags: 64 });
}

/** /quiz list */
async function handleQuizList(interaction) {
  const category =
    interaction.options.getString("category")?.toLowerCase() || null;
  const difficulty = interaction.options.getString("difficulty") || null;
  const search = interaction.options.getString("search") || null;
  const page = Math.max(1, interaction.options.getInteger("page") || 1);
  const showCompleted = !!interaction.options.getBoolean("show_completed");
  const PAGE_SIZE = 5;

  const filter = { guildId: interaction.guild.id };
  if (category) filter.category = category;
  if (difficulty) filter.difficulty = difficulty;
  if (search) filter.question = { $regex: search, $options: "i" };

  const quizzes = await Quiz.find(filter).sort({ createdAt: -1 });
  if (!quizzes.length)
    return interaction.reply({ content: "ℹ️ Aucun quiz trouvé.", flags: 64 });

  const quizIds = quizzes.map((q) => q._id);
  const progresses = await Progress.find({
    guildId: interaction.guild.id,
    userId: interaction.user.id,
    quizId: { $in: quizIds },
  });
  const progMap = new Map(progresses.map((p) => [String(p.quizId), p]));

  const available = [],
    completed = [];
  for (const q of quizzes) {
    const p = progMap.get(String(q._id));
    if (p && p.passed) completed.push({ quiz: q, progress: p });
    else available.push({ quiz: q, progress: p });
  }
  const display = showCompleted ? [...available, ...completed] : available;
  if (!display.length)
    return interaction.reply({
      content: showCompleted
        ? "ℹ️ Aucun quiz."
        : "🎉 Tu as réussi tous les quiz disponibles!",
      flags: 64,
    });

  const totalPages = Math.ceil(display.length / PAGE_SIZE);
  const curPage = Math.min(page, totalPages);
  const items = display.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const embed = new EmbedBuilder()
    .setTitle("📝 Quiz disponibles")
    .setColor("#06b6d4")
    .setFooter({ text: `Page ${curPage}/${totalPages}` })
    .setTimestamp();
  items.forEach(({ quiz, progress }) => {
    const status = progress?.passed ? "✅ Complété" : "🟡 Disponible";
    const attempts = progress
      ? ` (${progress.attempts} tentative${progress.attempts > 1 ? "s" : ""})`
      : "";
    embed.addFields({
      name: `${status}${attempts} — ${quiz.points} pts — ${quiz.difficulty?.toUpperCase() || "MOYEN"}`,
      value: `ID: \`${quiz._id}\`\nCat: ${quiz.category}\nQ: ${quiz.question}`,
    });
  });

  const rows = [];
  const takeRow = new ActionRowBuilder();
  items.forEach(({ quiz, progress }) => {
    if (!progress?.passed)
      takeRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`quiz_take:${quiz._id}`)
          .setLabel(`Prendre (${quiz.points})`)
          .setStyle(ButtonStyle.Primary),
      );
    else
      takeRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`quiz_view:${quiz._id}`)
          .setLabel(`Voir`)
          .setStyle(ButtonStyle.Secondary),
      );
  });
  if (takeRow.components.length) rows.push(takeRow);

  if (totalPages > 1) {
    const nav = new ActionRowBuilder();
    nav.addComponents(
      new ButtonBuilder()
        .setCustomId(
          `quiz_nav:${curPage - 1}:${category || ""}:${difficulty || ""}:${showCompleted}`,
        )
        .setLabel("◀️")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(curPage <= 1),
      new ButtonBuilder()
        .setCustomId(
          `quiz_nav:${curPage + 1}:${category || ""}:${difficulty || ""}:${showCompleted}`,
        )
        .setLabel("▶️")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(curPage >= totalPages),
    );
    rows.push(nav);
  }

  return interaction.reply({ embeds: [embed], components: rows, flags: 64 });
}

/** Present quiz privately (used by /quiz take and button) */
async function presentQuizEphemeral(interaction, quiz, initiatorId, timeSec) {
  const embed = new EmbedBuilder()
    .setTitle(
      `🧠 Quiz — ${String(quiz.category).toUpperCase()} — ${String(quiz.difficulty).toUpperCase()}`,
    )
    .setDescription(`**${String(quiz.question)}**`)
    .setColor(diffColor(quiz.difficulty || "moyen"))
    .addFields(
      { name: "Points", value: `${quiz.points}`, inline: true },
      { name: "Temps", value: formatTime(timeSec), inline: true },
      {
        name: "Tentatives max",
        value: `${quiz.attemptLimit ?? "illimité"}`,
        inline: true,
      },
    )
    .setTimestamp();

  const row = new ActionRowBuilder();
  quiz.options.forEach((opt, i) =>
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`quiz_answer:${quiz._id}:${i}:${initiatorId}`)
        .setLabel(`${i + 1}. ${String(opt)}`)
        .setStyle(ButtonStyle.Secondary),
    ),
  );

  await interaction.reply({ embeds: [embed], components: [row], flags: 64 });
  return interaction.fetchReply();
}

/** /quiz take */
async function handleQuizTake(interaction) {
  const idRaw = extractObjectId(interaction.options.getString("quizid", true));
  const timeSec = interaction.options.getInteger("time") || QUIZ_DEFAULT_TIME;
  const quiz = await Quiz.findById(idRaw);
  if (!quiz)
    return interaction.reply({ content: "❌ Quiz introuvable.", flags: 64 });

  const prog = await Progress.findOne({
    guildId: interaction.guild.id,
    quizId: quiz._id,
    userId: interaction.user.id,
  });
  if (prog && prog.passed)
    return interaction.reply({
      content: "✅ Tu as déjà réussi ce quiz.",
      flags: 64,
    });

  // attempt limit check
  if (quiz.attemptLimit && prog && prog.attempts >= quiz.attemptLimit) {
    return interaction.reply({
      content: `❌ Tu as atteint le nombre maximal de tentatives (${quiz.attemptLimit}).`,
      flags: 64,
    });
  }

  // cooldown check
  if (quiz.retryCooldown) {
    if (prog && prog.lastAttemptAt) {
      const nextAvailable = new Date(
        prog.lastAttemptAt.getTime() + quiz.retryCooldown * 1000,
      );
      if (Date.now() < nextAvailable.getTime()) {
        const remain = Math.ceil((nextAvailable.getTime() - Date.now()) / 1000);
        return interaction.reply({
          content: `⏳ Tu dois attendre ${remain}s avant de retenter ce quiz.`,
          flags: 64,
        });
      }
    }
  }

  const message = await presentQuizEphemeral(
    interaction,
    quiz,
    interaction.user.id,
    timeSec,
  );

  // collector for answer buttons
  const filter = (i) =>
    i.customId && i.customId.startsWith(`quiz_answer:${quiz._id}:`);
  const collector = message.createMessageComponentCollector({
    filter,
    time: timeSec * 1000,
    componentType: ComponentType.Button,
  });

  collector.on("collect", async (i) => {
    // only initiator
    const parts = i.customId.split(":"); // quiz_answer:quizId:idx:userid
    const idx = parseInt(parts[2], 10);
    const initiator = parts[3];
    if (i.user.id !== initiator)
      return i.reply({
        content: "❌ Ce quiz ne t'est pas destiné.",
        flags: 64,
      });

    // disable buttons
    try {
      const disabled = message.components.map((ar) => {
        const newRow = new ActionRowBuilder();
        for (const c of ar.components)
          newRow.addComponents(ButtonBuilder.from(c).setDisabled(true));
        return newRow;
      });
      await i.update({ components: disabled });
    } catch (e) {}

    const isCorrect = idx === quiz.correctIndex;
    const now = new Date();
    const progUpdate = await Progress.findOneAndUpdate(
      { guildId: interaction.guild.id, quizId: quiz._id, userId: i.user.id },
      {
        $inc: { attempts: 1 },
        $set: { lastAttemptAt: now, passed: isCorrect },
      },
      { upsert: true, new: true },
    );

    let scoreDoc = await Score.findOne({
      guildId: interaction.guild.id,
      userId: i.user.id,
    });
    if (!scoreDoc)
      scoreDoc = new Score({
        guildId: interaction.guild.id,
        userId: i.user.id,
        score: 0,
      });

    if (isCorrect) {
      const pointsEarned = Math.round(quiz.points * CORRECT_REWARD_MULTIPLIER);
      scoreDoc.score += pointsEarned;
      await scoreDoc.save();

      const ok = new EmbedBuilder()
        .setTitle("✅ Bonne réponse")
        .setColor("#16a34a")
        .setDescription(
          `Tu as gagné **${pointsEarned}** pts — total: **${scoreDoc.score}** pts`,
        )
        .addFields({
          name: "Tentatives",
          value: `${progUpdate.attempts}`,
          inline: true,
        });
      if (quiz.explanation && !quiz.explanationAfterAttempt)
        ok.addFields({ name: "Explication", value: String(quiz.explanation) });

      await i.followUp({ embeds: [ok], flags: 64 });
    } else {
      scoreDoc.score = clamp0(scoreDoc.score - WRONG_PENALTY);
      await scoreDoc.save();

      const fail = new EmbedBuilder()
        .setTitle("❌ Mauvaise réponse")
        .setColor("#dc2626")
        .setDescription(
          `La bonne réponse: **${quiz.options[quiz.correctIndex]}**\n-${WRONG_PENALTY} pts — total: **${scoreDoc.score}** pts`,
        )
        .addFields({
          name: "Tentatives",
          value: `${progUpdate.attempts}`,
          inline: true,
        });
      if (quiz.explanation && quiz.explanationAfterAttempt)
        fail.addFields({
          name: "Explication",
          value: String(quiz.explanation),
        });

      await i.followUp({ embeds: [fail], flags: 64 });
    }

    collector.stop();
  });

  collector.on("end", (collected, reason) => {
    if (reason === "time" && collected.size === 0) {
      try {
        const disabled = message.components.map((ar) => {
          const newRow = new ActionRowBuilder();
          for (const c of ar.components)
            newRow.addComponents(ButtonBuilder.from(c).setDisabled(true));
          return newRow;
        });
        message.edit({ components: disabled }).catch(() => {});
      } catch {}
      interaction
        .followUp({
          content: "⏰ Temps écoulé. Tu n'as pas répondu.",
          flags: 64,
        })
        .catch(() => {});
    }
  });
}

/** /quiz bookmark */
async function handleQuizBookmark(interaction) {
  const id = extractObjectId(interaction.options.getString("quizid", true));
  const quiz = await Quiz.findById(id);
  if (!quiz)
    return interaction.reply({ content: "❌ Quiz introuvable.", flags: 64 });

  const existing = await Bookmark.findOne({
    guildId: interaction.guild.id,
    userId: interaction.user.id,
    quizId: quiz._id,
  });
  if (existing) {
    await Bookmark.deleteOne({ _id: existing._id });
    return interaction.reply({ content: "✅ Bookmark supprimé.", flags: 64 });
  } else {
    await Bookmark.create({
      guildId: interaction.guild.id,
      userId: interaction.user.id,
      quizId: quiz._id,
    });
    return interaction.reply({
      content: "✅ Quiz ajouté à tes bookmarks.",
      flags: 64,
    });
  }
}

/** /quiz bookmarks */
async function handleQuizBookmarks(interaction) {
  const list = await Bookmark.find({
    guildId: interaction.guild.id,
    userId: interaction.user.id,
  }).limit(50);
  if (!list.length)
    return interaction.reply({ content: "Tu n'as aucun bookmark.", flags: 64 });

  const quizIds = list.map((b) => b.quizId);
  const quizzes = await Quiz.find({ _id: { $in: quizIds } });
  const embed = new EmbedBuilder()
    .setTitle("🔖 Tes Bookmarks")
    .setColor("#8b5cf6")
    .setTimestamp();
  quizzes.forEach((q) =>
    embed.addFields({
      name: `${q.category} — ${q.points} pts`,
      value: `ID: \`${q._id}\`\nQ: ${q.question}`,
    }),
  );
  return interaction.reply({ embeds: [embed], flags: 64 });
}

/** /quiz scoreboard */
async function handleQuizScoreboard(interaction) {
  const category = interaction.options.getString("category") || null;
  if (!category) {
    const top = await Score.find({ guildId: interaction.guild.id })
      .sort({ score: -1 })
      .limit(10);
    if (!top.length)
      return interaction.reply({
        content: "ℹ️ Aucun score pour l'instant.",
        flags: 64,
      });
    const lines = await Promise.all(
      top.map(async (t, i) => {
        try {
          const u = await client.users.fetch(t.userId);
          return `${i + 1}. **${u.username}** — ${t.score} pts`;
        } catch {
          return `${i + 1}. Utilisateur inconnu — ${t.score} pts`;
        }
      }),
    );
    const embed = new EmbedBuilder()
      .setTitle("🏆 Classement Global")
      .setColor("#ffd700")
      .setDescription(lines.join("\n"))
      .setTimestamp();
    return interaction.reply({ embeds: [embed], flags: 64 });
  } else {
    // aggregate progress passed -> sum quiz.points per user for that category
    const agg = await Progress.aggregate([
      { $match: { guildId: interaction.guild.id, passed: true } },
      {
        $lookup: {
          from: "quizzes",
          localField: "quizId",
          foreignField: "_id",
          as: "quiz",
        },
      },
      { $unwind: "$quiz" },
      { $match: { "quiz.category": category.toLowerCase() } },
      { $group: { _id: "$userId", total: { $sum: "$quiz.points" } } },
      { $sort: { total: -1 } },
      { $limit: 10 },
    ]);
    if (!agg.length)
      return interaction.reply({
        content: `ℹ️ Aucun score pour la catégorie ${category}.`,
        flags: 64,
      });
    const lines = await Promise.all(
      agg.map(async (r, i) => {
        try {
          const u = await client.users.fetch(r._id);
          return `${i + 1}. **${u.username}** — ${r.total} pts`;
        } catch {
          return `${i + 1}. Utilisateur inconnu — ${r.total} pts`;
        }
      }),
    );
    const embed = new EmbedBuilder()
      .setTitle(`🏆 Classement — ${category}`)
      .setColor("#ffd700")
      .setDescription(lines.join("\n"))
      .setTimestamp();
    return interaction.reply({ embeds: [embed], flags: 64 });
  }
}

/** /quiz stats */
async function handleQuizStats(interaction) {
  const userId = interaction.user.id;
  const [scoreDoc, progresses, quizzes] = await Promise.all([
    Score.findOne({ guildId: interaction.guild.id, userId }),
    Progress.find({ guildId: interaction.guild.id, userId }),
    Quiz.find({ guildId: interaction.guild.id }),
  ]);
  const completed = progresses.filter((p) => p.passed);
  const totalAttempts = progresses.reduce((s, p) => s + p.attempts, 0);
  const successRate = progresses.length
    ? Math.round((completed.length / progresses.length) * 100)
    : 0;

  // points per category
  const cat = {};
  for (const p of completed) {
    const q = quizzes.find((x) => String(x._id) === String(p.quizId));
    if (!q) continue;
    if (!cat[q.category]) cat[q.category] = { points: 0, count: 0 };
    cat[q.category].points += q.points;
    cat[q.category].count += 1;
  }

  const embed = new EmbedBuilder()
    .setTitle(`📊 Stats de ${interaction.user.username}`)
    .setColor("#7c3aed")
    .addFields(
      {
        name: "Score total",
        value: `${scoreDoc?.score || 0} pts`,
        inline: true,
      },
      { name: "Quiz complétés", value: `${completed.length}`, inline: true },
      { name: "Taux réussite", value: `${successRate}%`, inline: true },
      { name: "Tentatives totales", value: `${totalAttempts}`, inline: true },
    )
    .setTimestamp();
  if (Object.keys(cat).length) {
    embed.addFields({ name: "Points par catégorie", value: "\u200B" });
    for (const [k, v] of Object.entries(cat))
      embed.addFields({
        name: k.toUpperCase(),
        value: `${v.points} pts (${v.count} quiz)`,
        inline: true,
      });
  }
  return interaction.reply({ embeds: [embed], flags: 64 });
}

/** /quiz delete */
async function handleQuizDelete(interaction) {
  if (!(await isAdmin(interaction.member)))
    return interaction.reply({ content: "❌ Réservé aux admins.", flags: 64 });
  const id = extractObjectId(interaction.options.getString("quizid", true));
  const q = await Quiz.findById(id);
  if (!q)
    return interaction.reply({ content: "❌ Quiz introuvable.", flags: 64 });
  await Promise.all([
    Quiz.deleteOne({ _id: q._id }),
    Progress.deleteMany({ quizId: q._id }),
    Bookmark.deleteMany({ quizId: q._id }),
  ]);
  return interaction.reply({
    content: `✅ Quiz supprimé: ${q.question.substring(0, 80)}...`,
    flags: 64,
  });
}

// ---------- HOMEWORK HANDLERS ----------

async function handleHwCreate(interaction) {
  if (!(await isProf(interaction.member)))
    return interaction.reply({ content: "❌ Réservé aux profs.", flags: 64 });
  const title = interaction.options.getString("title", true);
  const description = interaction.options.getString("description") || "";
  const deadlineRaw = interaction.options.getString("deadline");
  const deadline = deadlineRaw ? new Date(deadlineRaw) : null;
  const hw = new Homework({
    guildId: interaction.guild.id,
    title,
    description,
    createdBy: interaction.user.id,
    deadline,
  });
  await hw.save();
  return interaction.reply({
    content: `✅ Devoir créé (ID: \`${hw._id}\`).`,
    flags: 64,
  });
}

async function handleHwSubmit(interaction) {
  const hwId = extractObjectId(
    interaction.options.getString("homeworkid", true),
  );
  const file = interaction.options.getAttachment("file", true);
  const hw = await Homework.findById(hwId);
  if (!hw)
    return interaction.reply({ content: "❌ Devoir introuvable.", flags: 64 });

  const sub = new Submission({
    homeworkId: hw._id,
    guildId: interaction.guild.id,
    userId: interaction.user.id,
    attachmentUrl: file.url,
    messageUrl: `https://discord.com/channels/${interaction.guild.id}/${interaction.channelId}/${interaction.id}`,
  });
  await sub.save();

  // notify prof role if present
  const profRole = interaction.guild.roles.cache.find(
    (r) => r.name === PROF_ROLE_NAME,
  );
  const mention = profRole ? `<@&${profRole.id}>` : `@${PROF_ROLE_NAME}`;
  await interaction.reply({
    content: `${mention} Nouveau dépôt: **${hw.title}** par ${interaction.user} (ID: \`${sub._id}\`)`,
  });
}

async function handleHwList(interaction) {
  if (!(await isProf(interaction.member)))
    return interaction.reply({ content: "❌ Réservé aux profs.", flags: 64 });
  const hwIdRaw = interaction.options.getString("homeworkid");
  if (!hwIdRaw) {
    // list homeworks
    const list = await Homework.find({ guildId: interaction.guild.id })
      .sort({ createdAt: -1 })
      .limit(50);
    if (!list.length)
      return interaction.reply({ content: "Aucun devoir.", flags: 64 });
    const embed = new EmbedBuilder()
      .setTitle("📚 Devoirs")
      .setColor("#06b6d4")
      .setTimestamp();
    list.forEach((h) =>
      embed.addFields({
        name: `ID: \`${h._id}\` — ${h.title}`,
        value: h.description || "—",
      }),
    );
    return interaction.reply({ embeds: [embed], flags: 64 });
  } else {
    // list submissions for homework
    const hwId = extractObjectId(hwIdRaw);
    const subs = await Submission.find({ homeworkId: hwId })
      .sort({ submittedAt: -1 })
      .limit(100);
    if (!subs.length)
      return interaction.reply({
        content: "Aucune soumission pour ce devoir.",
        flags: 64,
      });
    for (let i = 0; i < subs.length; i += 10) {
      const chunk = subs
        .slice(i, i + 10)
        .map(
          (s) =>
            `ID: \`${s._id}\` • <@${s.userId}> • ${s.submittedAt.toLocaleString()} • ${s.graded ? "Noté" : "Non noté"}`,
        )
        .join("\n");
      await interaction.channel.send({ content: `Soumissions:\n${chunk}` });
    }
    return interaction.reply({ content: "Liste envoyée.", flags: 64 });
  }
}

async function handleHwGrade(interaction) {
  if (!(await isProf(interaction.member)))
    return interaction.reply({ content: "❌ Réservé aux profs.", flags: 64 });
  const sid = extractObjectId(
    interaction.options.getString("submissionid", true),
  );
  const grade = interaction.options.getString("grade", true);
  const comment = interaction.options.getString("comment") || "";
  const sub = await Submission.findById(sid);
  if (!sub)
    return interaction.reply({ content: "Soumission introuvable.", flags: 64 });
  sub.graded = true;
  sub.grade = grade;
  sub.gradeComment = comment;
  sub.graderId = interaction.user.id;
  await sub.save();
  try {
    const u = await client.users.fetch(sub.userId);
    await u.send(`Ton devoir a été noté: ${grade}\nCommentaire: ${comment}`);
  } catch {}
  return interaction.reply({
    content: `✅ Soumission ${sid} notée: ${grade}`,
    flags: 64,
  });
}

async function handleHwMySubs(interaction) {
  const subs = await Submission.find({
    guildId: interaction.guild.id,
    userId: interaction.user.id,
  })
    .sort({ submittedAt: -1 })
    .limit(20);
  if (!subs.length)
    return interaction.reply({
      content: "Tu n'as pas de soumissions.",
      flags: 64,
    });
  const embed = new EmbedBuilder()
    .setTitle("✉️ Mes soumissions")
    .setColor("#8b5cf6")
    .setTimestamp();
  subs.forEach((s) =>
    embed.addFields({
      name: `ID: \`${s._id}\` — ${s.grade || (s.graded ? "Noté" : "En attente")}`,
      value: `Devoir: \`${s.homeworkId}\` • ${s.submittedAt.toLocaleString()}\nFichier: ${s.attachmentUrl}`,
    }),
  );
  return interaction.reply({ embeds: [embed], flags: 64 });
}

// ---------- Interaction dispatch ----------
client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const cmd = interaction.commandName;
      if (cmd === "quiz") {
        const sub = interaction.options.getSubcommand();
        switch (sub) {
          case "create":
            return handleQuizCreate(interaction);
          case "list":
            return handleQuizList(interaction);
          case "take":
            return handleQuizTake(interaction);
          case "bookmark":
            return handleQuizBookmark(interaction);
          case "bookmarks":
            return handleQuizBookmarks(interaction);
          case "scoreboard":
            return handleQuizScoreboard(interaction);
          case "stats":
            return handleQuizStats(interaction);
          case "delete":
            return handleQuizDelete(interaction);
          default:
            return interaction.reply({
              content: "Commande inconnue.",
              flags: 64,
            });
        }
      } else if (cmd === "hw") {
        const sub = interaction.options.getSubcommand();
        switch (sub) {
          case "create":
            return handleHwCreate(interaction);
          case "submit":
            return handleHwSubmit(interaction);
          case "list":
            return handleHwList(interaction);
          case "grade":
            return handleHwGrade(interaction);
          case "mysubs":
            return handleHwMySubs(interaction);
          default:
            return interaction.reply({
              content: "Commande HW inconnue.",
              flags: 64,
            });
        }
      }
    }

    // button interactions
    if (interaction.isButton()) {
      const [action, ...params] = interaction.customId.split(":");
      if (action === "quiz_nav") {
        // params: page, category, difficulty, showCompleted
        const page = parseInt(params[0], 10) || 1;
        // reuse list logic by building a pseudo-options object - simpler: call handleQuizList-like logic here
        // For brevity we reuse behavior: call handleQuizList but need to emulate options — easiest: call internal logic with overrides
        // We'll craft a tiny wrapper: send ephemeral updated list
        const category = params[1] || null;
        const difficulty = params[2] || null;
        const showCompleted = params[3] === "true";
        // build filter and render (similar to handleQuizList)
        const PAGE_SIZE = 5;
        const filter = { guildId: interaction.guild.id };
        if (category) filter.category = category;
        if (difficulty) filter.difficulty = difficulty;
        const quizzes = await Quiz.find(filter).sort({ createdAt: -1 });
        if (!quizzes.length)
          return interaction.update({
            content: "ℹ️ Aucun quiz.",
            components: [],
            embeds: [],
          });

        const quizIds = quizzes.map((q) => q._id);
        const progresses = await Progress.find({
          guildId: interaction.guild.id,
          userId: interaction.user.id,
          quizId: { $in: quizIds },
        });
        const progMap = new Map(progresses.map((p) => [String(p.quizId), p]));
        const available = [],
          completed = [];
        for (const q of quizzes) {
          const p = progMap.get(String(q._id));
          if (p && p.passed) completed.push({ quiz: q, progress: p });
          else available.push({ quiz: q, progress: p });
        }
        const display = showCompleted
          ? [...available, ...completed]
          : available;
        if (!display.length)
          return interaction.update({
            content: "ℹ️ Aucun quiz pour ce filtre.",
            components: [],
            embeds: [],
          });

        const total = Math.ceil(display.length / PAGE_SIZE);
        const cur = Math.min(Math.max(1, page), total);
        const pageItems = display.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);
        const embed = new EmbedBuilder()
          .setTitle("📝 Quiz disponibles")
          .setColor("#06b6d4")
          .setFooter({ text: `Page ${cur}/${total}` })
          .setTimestamp();
        pageItems.forEach(({ quiz, progress }) => {
          const status = progress?.passed ? "✅ Complété" : "🟡 Disponible";
          const attempts = progress
            ? ` (${progress.attempts} tentative${progress.attempts > 1 ? "s" : ""})`
            : "";
          embed.addFields({
            name: `${status}${attempts} — ${quiz.points} pts`,
            value: `ID: \`${quiz._id}\`\nCat: ${quiz.category}\nQ: ${quiz.question}`,
          });
        });
        const rows = [];
        const takeRow = new ActionRowBuilder();
        pageItems.forEach(({ quiz, progress }) => {
          if (!progress?.passed)
            takeRow.addComponents(
              new ButtonBuilder()
                .setCustomId(`quiz_take:${quiz._id}`)
                .setLabel(`Prendre (${quiz.points})`)
                .setStyle(ButtonStyle.Primary),
            );
          else
            takeRow.addComponents(
              new ButtonBuilder()
                .setCustomId(`quiz_view:${quiz._id}`)
                .setLabel("Voir")
                .setStyle(ButtonStyle.Secondary),
            );
        });
        if (takeRow.components.length) rows.push(takeRow);
        if (total > 1) {
          const nav = new ActionRowBuilder();
          nav.addComponents(
            new ButtonBuilder()
              .setCustomId(
                `quiz_nav:${cur - 1}:${category || ""}:${difficulty || ""}:${showCompleted}`,
              )
              .setLabel("◀️")
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(cur <= 1),
            new ButtonBuilder()
              .setCustomId(
                `quiz_nav:${cur + 1}:${category || ""}:${difficulty || ""}:${showCompleted}`,
              )
              .setLabel("▶️")
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(cur >= total),
          );
          rows.push(nav);
        }
        return interaction.update({ embeds: [embed], components: rows });
      }

      if (action === "quiz_take") {
        const quizId = extractObjectId(params[0]);
        const quiz = await Quiz.findById(quizId);
        if (!quiz)
          return interaction.reply({
            content: "❌ Quiz introuvable.",
            flags: 64,
          });
        const prog = await Progress.findOne({
          guildId: interaction.guild.id,
          quizId: quiz._id,
          userId: interaction.user.id,
        });
        if (prog && prog.passed)
          return interaction.reply({
            content: "✅ Tu as déjà réussi ce quiz.",
            flags: 64,
          });
        // present ephemeral
        const message = await presentQuizEphemeral(
          interaction,
          quiz,
          interaction.user.id,
          QUIZ_DEFAULT_TIME,
        );
        // collector logic same as in handleQuizTake but using message from button flow
        const filter = (i) =>
          i.customId && i.customId.startsWith(`quiz_answer:${quiz._id}:`);
        const collector = message.createMessageComponentCollector({
          filter,
          time: QUIZ_DEFAULT_TIME * 1000,
          componentType: ComponentType.Button,
        });
        collector.on("collect", async (i) => {
          const parts = i.customId.split(":");
          const idx = parseInt(parts[2], 10);
          const initiator = parts[3];
          if (i.user.id !== initiator)
            return i.reply({
              content: "❌ Ce quiz ne t'est pas destiné.",
              flags: 64,
            });
          try {
            const disabled = message.components.map((ar) => {
              const newRow = new ActionRowBuilder();
              for (const c of ar.components)
                newRow.addComponents(ButtonBuilder.from(c).setDisabled(true));
              return newRow;
            });
            await i.update({ components: disabled });
          } catch {}
          const isCorrect = idx === quiz.correctIndex;
          const now = new Date();
          const progUpdate = await Progress.findOneAndUpdate(
            {
              guildId: interaction.guild.id,
              quizId: quiz._id,
              userId: i.user.id,
            },
            {
              $inc: { attempts: 1 },
              $set: { lastAttemptAt: now, passed: isCorrect },
            },
            { upsert: true, new: true },
          );
          let scoreDoc = await Score.findOne({
            guildId: interaction.guild.id,
            userId: i.user.id,
          });
          if (!scoreDoc)
            scoreDoc = new Score({
              guildId: interaction.guild.id,
              userId: i.user.id,
              score: 0,
            });
          if (isCorrect) {
            const pts = Math.round(quiz.points * CORRECT_REWARD_MULTIPLIER);
            scoreDoc.score += pts;
            await scoreDoc.save();
            const ok = new EmbedBuilder()
              .setTitle("✅ Correct")
              .setColor("#16a34a")
              .setDescription(`+${pts} pts — Total: ${scoreDoc.score} pts`)
              .setTimestamp();
            if (quiz.explanation && !quiz.explanationAfterAttempt)
              ok.addFields({
                name: "Explication",
                value: String(quiz.explanation),
              });
            await i.followUp({ embeds: [ok], flags: 64 });
          } else {
            scoreDoc.score = clamp0(scoreDoc.score - WRONG_PENALTY);
            await scoreDoc.save();
            const fail = new EmbedBuilder()
              .setTitle("❌ Mauvaise réponse")
              .setColor("#dc2626")
              .setDescription(
                `La bonne réponse: **${quiz.options[quiz.correctIndex]}**\n-${WRONG_PENALTY} pts — Total: ${scoreDoc.score} pts`,
              )
              .setTimestamp();
            if (quiz.explanation && quiz.explanationAfterAttempt)
              fail.addFields({
                name: "Explication",
                value: String(quiz.explanation),
              });
            await i.followUp({ embeds: [fail], flags: 64 });
          }
          collector.stop();
        });
        collector.on("end", (collected, reason) => {
          if (reason === "time" && collected.size === 0) {
            try {
              const disabled = message.components.map((ar) => {
                const newRow = new ActionRowBuilder();
                for (const c of ar.components)
                  newRow.addComponents(ButtonBuilder.from(c).setDisabled(true));
                return newRow;
              });
              message.edit({ components: disabled }).catch(() => {});
            } catch {}
            interaction
              .followUp({ content: "⏰ Temps écoulé.", flags: 64 })
              .catch(() => {});
          }
        });
        return;
      }

      // other buttons might be quiz_view etc.
    }
  } catch (err) {
    console.error("Erreur interaction:", err);
    try {
      if (interaction.replied || interaction.deferred)
        await interaction.followUp({
          content: "❌ Erreur interne.",
          flags: 64,
        });
      else
        await interaction.reply({ content: "❌ Erreur interne.", flags: 64 });
    } catch {}
  }
});

// login
client.login(TOKEN).catch((err) => {
  console.error("Erreur login:", err);
  process.exit(1);
});

// keepalive server for Replit
const app = express();
app.get("/", (_, res) => res.send("Bot en ligne"));
app.listen(PORT, () => console.log(`Serveur web OK sur :${PORT}`));

// ---------- small helpers for formatting ----------
function formatTime(s) {
  if (!s) return "0s";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}
function diffColor(d) {
  if (!d) return "#0284c7";
  if (d === "facile") return "#22c55e";
  if (d === "moyen") return "#f59e0b";
  if (d === "difficile") return "#ef4444";
  return "#0284c7";
}
