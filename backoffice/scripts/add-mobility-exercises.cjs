/**
 * add-mobility-exercises.cjs — issue #562 (GC Fitness 2.4.0, rutinas de movilidad,
 * spec D8): create the mobility drills of the standard exercise library in prod.
 *
 * THE SOURCE OF TRUTH IS THE GENERATOR (`src/lib/gc-fitness/exercise-standard-library.ts`,
 * `flexibility` group). Every ITEM below mirrors one of its families: same doc id
 * (`std-flexibility-<slug>-<equipment>`), same bilingual name, metric, equipment and
 * muscle groups — `scripts/__tests__/add-mobility-exercises.test.ts` pins that agreement.
 * What this script adds on top of the generator's shape is what the sync script does not
 * write: `primaryMuscleGroup: "flexibility"`, `bodyweightLoadFactor: 0` (a mobility drill
 * never counts toward volume, #1307), `tracksWeight: false` (no weight column when a coach
 * drops it in a template), `deletedAt: null` explicit (the apps' catalog query is
 * `deletedAt == null`, #1398), bilingual descriptions and step-by-step instructions.
 *
 * No new vocabulary token: "mobility" = the `flexibility` muscle group (+ the group the
 * drill works). The "Estiramiento / Movilidad" preset of the workout generator selects by
 * that group alone.
 *
 * Standard-library convention (see add-resistance-band-exercises.cjs, #406): std-* doc ids,
 * source "wger", ownerId null, tags ["standard-library"]. Admin SDK, needs the
 * GC_FITNESS_FIREBASE_ADMIN_* vars from `.env.local`.
 *
 * IDEMPOTENT AND ADDITIVE: a doc that already exists is SKIPPED (never overwritten — its
 * media, curation flags and timestamps stay). A live ownerless doc whose name already
 * matches an item's (EN or ES, parenthetical stripped) is reported as a possible twin and
 * the item is skipped too, so this pass cannot create a #1111-class twin of a numeric doc.
 *
 * GIF is OPTIONAL. Drop a ping-pong preview at
 *   ~/Desktop/exercises-gifs-main/assets/<docId>.gif
 * A NEW doc picks it up on create. An EXISTING doc is never overwritten by the create pass,
 * so for a drill that is already in prod run `--attach-gifs` (2.4.2): it only fills live
 * docs that have NO media (gifUrl + thumbnailURL) and never replaces an existing gifUrl.
 * Without a GIF the apps fall back to the SF Symbol of its primary group
 * (`figure.flexibility`). Assets present as of 2.4.2:
 *   std-flexibility-ankle-cars-bodyweight.gif   (copy of ExerciseDB 1368 "ankle circles")
 *   std-flexibility-frog-stretch-bodyweight.gif (copy of ExerciseDB 2571 "rocking frog stretch")
 *
 * Run (from backoffice/):
 *   node scripts/add-mobility-exercises.cjs --dry-run      # preview the creates
 *   node scripts/add-mobility-exercises.cjs                # create the missing docs
 *   node scripts/add-mobility-exercises.cjs --retag        # arrayUnion `flexibility` on
 *                                                          # the retag targets (warm-ups,
 *                                                          # Dead Bug — #575)
 *   node scripts/add-mobility-exercises.cjs --retag --dry-run
 *   node scripts/add-mobility-exercises.cjs --allow-twins  # create even if a same-named
 *                                                          # live doc exists (NOT default)
 *   node scripts/add-mobility-exercises.cjs --attach-gifs --dry-run
 *   node scripts/add-mobility-exercises.cjs --attach-gifs  # attach local GIFs to existing
 *                                                          # live docs with no media (2.4.2)
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const ASSETS = path.join(os.homedir(), "Desktop", "exercises-gifs-main", "assets");
const COLLECTION = "exercises";
const PRIMARY = "flexibility";

/**
 * The two warm-up drills the spec retags with `flexibility` (D8) so the
 * "Estiramiento / Movilidad" preset offers them. Same change as the generator; this is
 * the prod side (`arrayUnion`, so the original groups stay).
 */
const RETAG_TARGETS = Object.freeze([
  "std-warmup-world-s-greatest-stretch-bodyweight",
  "std-warmup-warm-up-hips-bodyweight",
  // #575 (from gc-fitness#1796): the owner counts Dead Bug as mobility. Both equipments; the
  // bodyweight std-* doc is DELETED in prod (merged into the numeric `0276`, #1111), so the
  // retag skips it and reaches the live twin through RETAG_LEGACY_TARGETS below.
  "std-core-dead-bug-bodyweight",
  "std-core-dead-bug-medicine-ball",
]);

/**
 * Live prod docs that are NOT generator ids but ARE the pickable standard-library twin of a
 * retag target (numeric CSV ids the std-* doc was merged into). Same arrayUnion; listed apart
 * because the generator test cannot pin them.
 */
const RETAG_LEGACY_TARGETS = Object.freeze([
  "0276", // Dead Bug (Bodyweight) — std-core-dead-bug-bodyweight has mergedInto: "0276"
]);

/**
 * One entry per generator family. `name` is the generator's display name (with the
 * equipment suffix) so a later `sync-standard-exercise-library.ts` run is a no-op on it.
 * `en`/`es` are the instruction steps — SAME count on both sides (3–5).
 */
const ITEMS = [
  {
    docId: "std-flexibility-90-90-hip-switch-bodyweight",
    name: { en: "90/90 Hip Switch (Bodyweight)", es: "Cambio de cadera 90/90 (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "glutes"],
    targetMuscles: ["Hip rotators"],
    secondaryMuscles: ["Glutes", "Adductors"],
    variations: ["Hip CARs", "Pigeon Pose"],
    description: {
      en: "Seated hip mobility drill: both legs bent at 90 degrees, rotate the hips to switch the front leg from side to side without using the hands.",
      es: "Movilidad de cadera sentado: las dos piernas flexionadas a 90 grados, rotá la cadera para cambiar la pierna de adelante de un lado al otro sin usar las manos.",
    },
    keywords: ["90/90 Hip Switch", "Cambio de cadera 90/90", "90/90", "Shin Box", "Hip mobility", "Movilidad de cadera", "Movilidad"],
    en: [
      "Sit on the floor with your front shin parallel to your hips and your back shin pointing behind you, both knees bent to 90 degrees.",
      "Sit tall, lift your hands off the floor and keep your chest up.",
      "Lift both knees, pivot on your sit bones and rotate your hips so the back leg becomes the front leg on the other side.",
      "Settle into the new 90/90 position with both knees down, then switch back.",
    ],
    es: [
      "Sentate en el piso con la canilla de adelante paralela a la cadera y la de atrás apuntando hacia atrás, las dos rodillas a 90 grados.",
      "Erguite, despegá las manos del piso y mantené el pecho arriba.",
      "Levantá las dos rodillas, pivotá sobre los isquiones y rotá la cadera para que la pierna de atrás pase a ser la de adelante del otro lado.",
      "Acomodate en la nueva posición 90/90 con las dos rodillas abajo y volvé a cambiar.",
    ],
  },
  {
    docId: "std-flexibility-hip-cars-bodyweight",
    name: { en: "Hip CARs (Bodyweight)", es: "CARs de cadera (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "glutes"],
    targetMuscles: ["Hip joint"],
    secondaryMuscles: ["Glutes", "Hip flexors"],
    variations: ["90/90 Hip Switch", "Warm-up Hips"],
    description: {
      en: "Controlled Articular Rotations for the hip: slow, maximal-range circles of one leg while the rest of the body stays completely still.",
      es: "Rotaciones articulares controladas de cadera: círculos lentos y de máximo rango con una pierna mientras el resto del cuerpo queda quieto.",
    },
    keywords: ["Hip CARs", "CARs de cadera", "Controlled Articular Rotations", "Rotaciones controladas", "Hip circles", "Círculos de cadera", "Movilidad"],
    en: [
      "Stand tall holding a wall or post for balance and brace your trunk so only the hip moves.",
      "Lift one knee as high as you can in front of you.",
      "Open the knee out to the side, then rotate the hip so the foot sweeps behind you.",
      "Extend the leg back, return to standing and reverse the direction for the next rep.",
    ],
    es: [
      "Parate erguido agarrándote de una pared o poste y activá el tronco para que sólo se mueva la cadera.",
      "Levantá una rodilla lo más alto que puedas al frente.",
      "Abrí la rodilla hacia el costado y rotá la cadera para que el pie barra hacia atrás.",
      "Extendé la pierna atrás, volvé a pararte y hacé la siguiente repetición en sentido contrario.",
    ],
  },
  {
    docId: "std-flexibility-shoulder-cars-bodyweight",
    name: { en: "Shoulder CARs (Bodyweight)", es: "CARs de hombro (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "shoulders"],
    targetMuscles: ["Shoulder joint"],
    secondaryMuscles: ["Rotator cuff", "Scapular stabilizers"],
    variations: ["Wall Angels", "Scapular Wall Slides"],
    description: {
      en: "Controlled Articular Rotations for the shoulder: one arm traces the largest, slowest circle it can while the torso and neck stay still.",
      es: "Rotaciones articulares controladas de hombro: un brazo dibuja el círculo más grande y lento posible mientras el torso y el cuello quedan quietos.",
    },
    keywords: ["Shoulder CARs", "CARs de hombro", "Controlled Articular Rotations", "Rotaciones controladas", "Shoulder circles", "Círculos de hombro", "Movilidad"],
    en: [
      "Stand tall with your arms at your sides and brace your trunk so the shoulder blade, not the spine, does the moving.",
      "Raise one straight arm forward and up overhead as far as it goes, palm facing in.",
      "At the top, rotate the palm outward and continue the circle behind you, reaching down and back.",
      "Finish with the arm at your side and reverse the direction for the next rep.",
    ],
    es: [
      "Parate erguido con los brazos a los costados y activá el tronco para que se mueva el omóplato y no la columna.",
      "Subí un brazo estirado hacia adelante y arriba, lo más alto que llegue, con la palma hacia adentro.",
      "Arriba, girá la palma hacia afuera y seguí el círculo por detrás, estirando hacia abajo y atrás.",
      "Terminá con el brazo al costado y hacé la siguiente repetición en sentido contrario.",
    ],
  },
  {
    docId: "std-flexibility-ankle-cars-bodyweight",
    name: { en: "Ankle CARs (Bodyweight)", es: "CARs de tobillo (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "calves"],
    targetMuscles: ["Ankle joint"],
    secondaryMuscles: ["Calves", "Tibialis anterior"],
    variations: ["Ankle Rocks", "Calf Stretch"],
    description: {
      en: "Controlled Articular Rotations for the ankle: slow, full-range circles of the foot with the knee fixed.",
      es: "Rotaciones articulares controladas de tobillo: círculos lentos y de rango completo con el pie, manteniendo la rodilla fija.",
    },
    keywords: ["Ankle CARs", "CARs de tobillo", "Ankle circles", "Círculos de tobillo", "Controlled Articular Rotations", "Movilidad"],
    en: [
      "Sit or stand with one foot off the floor and the knee still.",
      "Pull the toes up toward the shin as far as they go.",
      "Turn the foot outward, then point the toes down as far as possible.",
      "Turn the foot inward to complete the circle, then reverse the direction.",
    ],
    es: [
      "Sentate o parate con un pie en el aire y la rodilla quieta.",
      "Llevá los dedos hacia la canilla lo más que puedas.",
      "Girá el pie hacia afuera y después apuntá los dedos hacia abajo todo lo posible.",
      "Girá el pie hacia adentro para completar el círculo y después cambiá el sentido.",
    ],
  },
  {
    docId: "std-flexibility-deep-squat-hold-bodyweight",
    name: { en: "Deep Squat Hold (Bodyweight)", es: "Sentadilla profunda sostenida (Peso corporal)" },
    metric: "time",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "legs", "glutes"],
    targetMuscles: ["Hips", "Ankles"],
    secondaryMuscles: ["Adductors", "Lower back"],
    variations: ["Cossack Squat", "Ankle Rocks"],
    description: {
      en: "Static hold at the bottom of a deep squat, heels down and chest up, to open the hips and ankles.",
      es: "Posición sostenida en el fondo de una sentadilla profunda, talones apoyados y pecho arriba, para abrir cadera y tobillos.",
    },
    keywords: ["Deep Squat Hold", "Sentadilla profunda sostenida", "Squat Hold", "Deep squat", "Sentadilla profunda", "Movilidad"],
    en: [
      "Stand with your feet slightly wider than your hips and toes turned out a little.",
      "Sink all the way down into a deep squat, keeping your heels on the floor.",
      "Press your elbows into your knees to open the hips and keep your chest up.",
      "Hold the position, breathing slowly, for the prescribed time.",
    ],
    es: [
      "Parate con los pies un poco más abiertos que la cadera y las puntas levemente hacia afuera.",
      "Bajá hasta el fondo de una sentadilla profunda, con los talones apoyados en el piso.",
      "Empujá los codos contra las rodillas para abrir la cadera y mantené el pecho arriba.",
      "Sostené la posición respirando despacio durante el tiempo indicado.",
    ],
  },
  {
    docId: "std-flexibility-cossack-squat-bodyweight",
    name: { en: "Cossack Squat (Bodyweight)", es: "Sentadilla cosaca (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "legs", "glutes"],
    targetMuscles: ["Adductors"],
    secondaryMuscles: ["Glutes", "Hamstrings"],
    variations: ["Deep Squat Hold", "Frog Stretch"],
    description: {
      en: "Lateral squat shifting the weight fully onto one leg while the other stays straight with the toes up — hip and adductor mobility.",
      es: "Sentadilla lateral llevando todo el peso a una pierna mientras la otra queda estirada con la punta del pie arriba: movilidad de cadera y aductores.",
    },
    keywords: ["Cossack Squat", "Sentadilla cosaca", "Side squat", "Sentadilla lateral", "Adductor mobility", "Movilidad"],
    en: [
      "Stand with a wide stance, feet pointing slightly outward.",
      "Shift your weight onto one leg and sit down toward that heel as deep as you can.",
      "Keep the other leg straight with the toes pointing up and the heel on the floor.",
      "Push back to the center and repeat to the other side.",
    ],
    es: [
      "Parate con los pies bien separados y las puntas levemente hacia afuera.",
      "Pasá el peso a una pierna y bajá hacia ese talón lo más profundo que puedas.",
      "Mantené la otra pierna estirada con la punta del pie hacia arriba y el talón apoyado.",
      "Volvé al centro y repetí hacia el otro lado.",
    ],
  },
  {
    docId: "std-flexibility-couch-stretch-bodyweight",
    name: { en: "Couch Stretch (Bodyweight)", es: "Estiramiento del sofá (Peso corporal)" },
    metric: "time",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "quadriceps"],
    targetMuscles: ["Hip flexors", "Quadriceps"],
    secondaryMuscles: ["Glutes"],
    variations: ["Hip Flexor Lunge Stretch", "Quad Stretch"],
    description: {
      en: "Kneeling stretch with the rear shin against a wall or couch, targeting the quad and hip flexor of the back leg.",
      es: "Estiramiento de rodillas con la canilla de atrás apoyada contra una pared o sofá, para el cuádriceps y el flexor de cadera de la pierna de atrás.",
    },
    keywords: ["Couch Stretch", "Estiramiento del sofá", "Hip flexor stretch", "Estiramiento de cuádriceps", "Kneeling quad stretch", "Movilidad"],
    en: [
      "Kneel facing away from a wall or couch and place one shin against it, knee on the floor.",
      "Step the other foot forward into a lunge position.",
      "Squeeze the glute of the back leg and tuck your pelvis so the stretch lands on the front of the hip and thigh.",
      "Keep your torso upright and hold, then switch legs.",
    ],
    es: [
      "Arrodillate de espaldas a una pared o sofá y apoyá una canilla contra ella, con la rodilla en el piso.",
      "Llevá el otro pie adelante en posición de zancada.",
      "Apretá el glúteo de la pierna de atrás y meté la pelvis para que el estiramiento caiga en el frente de la cadera y el muslo.",
      "Mantené el torso erguido, sostené y después cambiá de pierna.",
    ],
  },
  {
    docId: "std-flexibility-frog-stretch-bodyweight",
    name: { en: "Frog Stretch (Bodyweight)", es: "Estiramiento de rana (Peso corporal)" },
    metric: "time",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "legs"],
    targetMuscles: ["Adductors"],
    secondaryMuscles: ["Hip flexors", "Groin"],
    variations: ["Butterfly Stretch", "Cossack Squat"],
    description: {
      en: "Kneeling adductor stretch with the knees wide and the hips sinking back and down.",
      es: "Estiramiento de aductores de rodillas, con las rodillas bien abiertas y la cadera bajando hacia atrás.",
    },
    keywords: ["Frog Stretch", "Estiramiento de rana", "Frog Pose", "Postura de la rana", "Adductor stretch", "Estiramiento de aductores", "Movilidad"],
    en: [
      "Start on all fours and slide your knees out wide, keeping your shins parallel and feet turned out.",
      "Lower onto your forearms with your hips in line with your knees.",
      "Gently rock your hips back toward your heels until you feel the stretch in the inner thighs.",
      "Hold the position, breathing slowly, for the prescribed time.",
    ],
    es: [
      "Empezá en cuatro apoyos y deslizá las rodillas hacia afuera, con las canillas paralelas y los pies hacia afuera.",
      "Bajá a los antebrazos con la cadera alineada con las rodillas.",
      "Llevá la cadera suavemente hacia los talones hasta sentir el estiramiento en la parte interna de los muslos.",
      "Sostené la posición respirando despacio durante el tiempo indicado.",
    ],
  },
  {
    docId: "std-flexibility-hip-flexor-lunge-stretch-bodyweight",
    name: { en: "Hip Flexor Lunge Stretch (Bodyweight)", es: "Estiramiento de flexores de cadera en zancada (Peso corporal)" },
    metric: "time",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "quadriceps", "glutes"],
    targetMuscles: ["Hip flexors"],
    secondaryMuscles: ["Quadriceps", "Glutes"],
    variations: ["Couch Stretch", "Runners Stretch"],
    description: {
      en: "Half-kneeling lunge stretch for the hip flexors of the back leg.",
      es: "Estiramiento en zancada con una rodilla en el piso para los flexores de cadera de la pierna de atrás.",
    },
    keywords: ["Hip Flexor Lunge Stretch", "Estiramiento de flexores de cadera", "Hip flexor stretch", "Kneeling lunge", "Zancada", "Psoas", "Movilidad"],
    en: [
      "Kneel on one knee with the other foot flat in front of you, both knees at about 90 degrees.",
      "Squeeze the glute of the back leg and tuck your pelvis slightly.",
      "Shift your hips forward until you feel the stretch at the front of the back hip.",
      "Hold with the torso upright, then switch sides.",
    ],
    es: [
      "Apoyá una rodilla en el piso con el otro pie adelante, las dos rodillas a unos 90 grados.",
      "Apretá el glúteo de la pierna de atrás y meté un poco la pelvis.",
      "Llevá la cadera hacia adelante hasta sentir el estiramiento en el frente de la cadera de atrás.",
      "Sostené con el torso erguido y después cambiá de lado.",
    ],
  },
  {
    docId: "std-flexibility-thread-the-needle-bodyweight",
    name: { en: "Thread the Needle (Bodyweight)", es: "Enhebrar la aguja (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "back", "shoulders"],
    targetMuscles: ["Thoracic spine"],
    secondaryMuscles: ["Shoulders", "Lats"],
    variations: ["Thoracic Rotation", "Cat-Cow"],
    description: {
      en: "Quadruped thoracic rotation: one arm reaches under the body and then opens up to the ceiling.",
      es: "Rotación torácica en cuatro apoyos: un brazo pasa por debajo del cuerpo y después se abre hacia el techo.",
    },
    keywords: ["Thread the Needle", "Enhebrar la aguja", "Thoracic rotation", "Rotación torácica", "Quadruped rotation", "Movilidad"],
    en: [
      "Start on all fours with your hands under your shoulders and knees under your hips.",
      "Slide one hand, palm up, under your chest and across to the opposite side, lowering that shoulder toward the floor.",
      "Reverse the movement and open the same arm up toward the ceiling, following it with your eyes.",
      "Return to all fours and repeat on the other side.",
    ],
    es: [
      "Empezá en cuatro apoyos con las manos debajo de los hombros y las rodillas debajo de la cadera.",
      "Deslizá una mano, con la palma hacia arriba, por debajo del pecho hacia el lado opuesto, bajando ese hombro hacia el piso.",
      "Volvé y abrí el mismo brazo hacia el techo, siguiéndolo con la mirada.",
      "Volvé a cuatro apoyos y repetí del otro lado.",
    ],
  },
  {
    docId: "std-flexibility-scapular-wall-slides-bodyweight",
    name: { en: "Scapular Wall Slides (Bodyweight)", es: "Deslizamientos escapulares en pared (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "shoulders", "back"],
    targetMuscles: ["Scapular stabilizers"],
    secondaryMuscles: ["Shoulders", "Upper back"],
    variations: ["Wall Angels", "Shoulder CARs"],
    description: {
      en: "Standing with the forearms on a wall, slide the arms up overhead keeping the shoulder blades moving smoothly — shoulder and upper-back mobility.",
      es: "De pie con los antebrazos apoyados en una pared, deslizá los brazos hacia arriba manteniendo los omóplatos moviéndose con control: movilidad de hombros y espalda alta.",
    },
    keywords: ["Scapular Wall Slides", "Deslizamientos escapulares en pared", "Wall Slides", "Deslizamiento en pared", "Scapular mobility", "Movilidad escapular", "Movilidad"],
    en: [
      "Stand facing a wall with your forearms on it, elbows at shoulder height and hands shoulder-width apart.",
      "Press lightly into the wall and brace your trunk so your ribs stay down.",
      "Slide your forearms up the wall as high as you can without arching your back or shrugging.",
      "Pull the shoulder blades down to slide back to the start and repeat.",
    ],
    es: [
      "Parate frente a una pared con los antebrazos apoyados, los codos a la altura de los hombros y las manos al ancho de los hombros.",
      "Presioná suavemente la pared y activá el tronco para que las costillas queden abajo.",
      "Deslizá los antebrazos hacia arriba lo más alto que puedas sin arquear la espalda ni encoger los hombros.",
      "Bajá los omóplatos para volver al inicio y repetí.",
    ],
  },
  {
    docId: "std-flexibility-wall-angels-bodyweight",
    name: { en: "Wall Angels (Bodyweight)", es: "Ángeles de pared (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "shoulders", "back"],
    targetMuscles: ["Shoulders"],
    secondaryMuscles: ["Upper back", "Thoracic spine"],
    variations: ["Scapular Wall Slides", "Shoulder CARs"],
    description: {
      en: "Back against a wall, sweep the arms from a W to a Y keeping the wrists and elbows on the wall — shoulder and thoracic mobility.",
      es: "Con la espalda contra una pared, llevá los brazos de una W a una Y manteniendo muñecas y codos pegados a la pared: movilidad de hombros y torácica.",
    },
    keywords: ["Wall Angels", "Ángeles de pared", "Wall snow angels", "Ángeles en la pared", "Shoulder mobility", "Movilidad de hombros", "Movilidad"],
    en: [
      "Stand with your back, head and glutes against a wall, feet a step away from it.",
      "Bend your elbows to 90 degrees and press the backs of your hands and elbows into the wall, forming a W.",
      "Slide your arms up the wall until they form a Y, keeping contact with the wall.",
      "Slide back down to the W and repeat.",
    ],
    es: [
      "Parate con la espalda, la cabeza y los glúteos contra una pared, con los pies a un paso de ella.",
      "Flexioná los codos a 90 grados y apoyá el dorso de las manos y los codos en la pared formando una W.",
      "Deslizá los brazos hacia arriba hasta formar una Y, sin perder el contacto con la pared.",
      "Bajá otra vez a la W y repetí.",
    ],
  },
  {
    docId: "std-flexibility-shoulder-dislocates-resistance-band",
    name: { en: "Shoulder Dislocates (Resistance Band)", es: "Dislocaciones de hombro (Banda elástica)" },
    metric: "reps",
    equipment: ["resistance_band"],
    muscleGroups: ["flexibility", "shoulders"],
    targetMuscles: ["Shoulders"],
    secondaryMuscles: ["Chest", "Upper back"],
    variations: ["Wall Angels", "Shoulder CARs"],
    description: {
      en: "Overhead pass-through with a band: arms straight, the band travels from the front of the hips over the head to the lower back and back again.",
      es: "Pasada por encima de la cabeza con una banda: brazos estirados, la banda va del frente de la cadera por sobre la cabeza hasta la espalda baja y vuelve.",
    },
    keywords: ["Shoulder Dislocates", "Dislocaciones de hombro", "Shoulder pass-throughs", "Pasadas de hombro", "Band pass-through", "Banda", "Resistance band", "Movilidad"],
    en: [
      "Hold a light band in front of your hips with a wide grip and straight arms.",
      "Keeping the arms straight, raise the band up and over your head.",
      "Continue behind you until the band touches your lower back, widening your grip if the shoulders pinch.",
      "Reverse the path back over your head to the start.",
    ],
    es: [
      "Sostené una banda liviana frente a la cadera con un agarre ancho y los brazos estirados.",
      "Con los brazos estirados, subí la banda por encima de la cabeza.",
      "Seguí hacia atrás hasta que la banda toque la espalda baja, abriendo el agarre si los hombros molestan.",
      "Hacé el camino inverso por encima de la cabeza hasta el inicio.",
    ],
  },
  {
    docId: "std-flexibility-ankle-rocks-bodyweight",
    name: { en: "Ankle Rocks (Bodyweight)", es: "Balanceos de tobillo (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "calves"],
    targetMuscles: ["Ankles"],
    secondaryMuscles: ["Calves", "Achilles"],
    variations: ["Ankle CARs", "Calf Stretch"],
    description: {
      en: "Half-kneeling ankle dorsiflexion drill: drive the knee forward over the toes keeping the heel on the floor.",
      es: "Dorsiflexión de tobillo con una rodilla en el piso: llevá la rodilla hacia adelante por encima de los dedos sin despegar el talón.",
    },
    keywords: ["Ankle Rocks", "Balanceos de tobillo", "Knee to wall", "Ankle dorsiflexion", "Dorsiflexión de tobillo", "Movilidad de tobillo", "Movilidad"],
    en: [
      "Kneel on one knee with the other foot flat in front of you, a hand's length from a wall if you have one.",
      "Keeping the front heel on the floor, drive that knee forward over the toes.",
      "Rock back to the start and repeat, aiming a little further each rep.",
    ],
    es: [
      "Apoyá una rodilla en el piso con el otro pie adelante, a una mano de distancia de una pared si tenés una.",
      "Sin despegar el talón de adelante, llevá esa rodilla hacia adelante por encima de los dedos.",
      "Volvé al inicio y repetí, buscando llegar un poco más lejos en cada repetición.",
    ],
  },
  {
    docId: "std-flexibility-hamstring-sweep-bodyweight",
    name: { en: "Hamstring Sweep (Bodyweight)", es: "Barrido de isquiotibiales (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "hamstrings"],
    targetMuscles: ["Hamstrings"],
    secondaryMuscles: ["Calves", "Lower back"],
    variations: ["Hamstring Stretch", "Runners Stretch"],
    description: {
      en: "Dynamic hamstring stretch: step forward onto the heel, toes up, and sweep both hands down past the front foot.",
      es: "Estiramiento dinámico de isquiotibiales: apoyá el talón adelante con la punta arriba y barré con las dos manos hacia abajo pasando el pie de adelante.",
    },
    keywords: ["Hamstring Sweep", "Barrido de isquiotibiales", "Hamstring sweeps", "Dynamic hamstring stretch", "Isquiotibiales", "Movilidad"],
    en: [
      "Stand tall and step one foot forward, resting it on the heel with the toes pulled up.",
      "Hinge at the hips with a flat back and sweep both hands down toward the floor past the front foot.",
      "Stand back up, step together and repeat with the other leg, walking forward or alternating in place.",
    ],
    es: [
      "Parate erguido y llevá un pie adelante apoyándolo en el talón con la punta hacia arriba.",
      "Hacé una bisagra de cadera con la espalda recta y barré con las dos manos hacia el piso pasando el pie de adelante.",
      "Volvé a pararte, juntá los pies y repetí con la otra pierna, caminando o alternando en el lugar.",
    ],
  },
  {
    docId: "std-flexibility-child-s-pose-to-cobra-bodyweight",
    name: { en: "Child's Pose to Cobra (Bodyweight)", es: "Postura del niño a cobra (Peso corporal)" },
    metric: "reps",
    equipment: ["bodyweight"],
    muscleGroups: ["flexibility", "back", "core"],
    targetMuscles: ["Spine"],
    secondaryMuscles: ["Lower back", "Abdominals"],
    variations: ["Child's Pose", "Cobra Stretch"],
    description: {
      en: "Flow between child's pose and cobra, moving the spine through full flexion and extension.",
      es: "Flujo entre la postura del niño y la cobra, llevando la columna por toda su flexión y extensión.",
    },
    keywords: ["Child's Pose to Cobra", "Postura del niño a cobra", "Child's pose", "Cobra", "Spinal flow", "Flujo de columna", "Movilidad"],
    en: [
      "Start kneeling and sit back onto your heels, reaching your arms forward and lowering your chest to the floor in child's pose.",
      "Slide forward along the floor until your hips are down and your hands are under your shoulders.",
      "Press through your hands to lift your chest into cobra, keeping the hips on the floor.",
      "Push back up through all fours into child's pose and repeat.",
    ],
    es: [
      "Arrodillate y sentate sobre los talones, estirando los brazos adelante y bajando el pecho al piso en la postura del niño.",
      "Deslizate hacia adelante por el piso hasta que la cadera quede abajo y las manos debajo de los hombros.",
      "Empujá con las manos para levantar el pecho en cobra, manteniendo la cadera en el piso.",
      "Volvé por cuatro apoyos a la postura del niño y repetí.",
    ],
  },
];

/** Port of `ExerciseIdentityMatch.normalizedName` (iOS / Android / functions / twins lib). */
function normalizedName(raw) {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Name with the equipment parenthetical removed: "Cossack Squat (Bodyweight)" → "Cossack Squat". */
function stripParenthetical(raw) {
  return String(raw ?? "").replace(/\s*\([^)]*\)\s*$/, "");
}

/** Same live predicate as the apps (memory exercise-live-predicate) + not merged away. */
function isLive(doc) {
  if (!doc || doc.deletedAt != null || doc.deleted === true) return false;
  return !(typeof doc.mergedInto === "string" && doc.mergedInto.trim());
}

/** The Firestore document for one ITEM (without timestamps). Exported for the test. */
function buildDoc(it, gifUrl) {
  return {
    id: it.docId,
    name: it.name,
    description: it.description,
    overview: it.description.en,
    muscleGroups: it.muscleGroups,
    primaryMuscleGroup: PRIMARY,
    equipment: it.equipment,
    bodyParts: ["FLEXIBILITY"],
    targetMuscles: it.targetMuscles,
    secondaryMuscles: it.secondaryMuscles,
    keywords: it.keywords,
    variations: it.variations ?? [],
    tags: ["standard-library"],
    source: "wger",
    metric: it.metric,
    // Authoring hints for the backoffice template form: no weight column and no
    // body-weight share toward volume (#1307: 0 = "does not count").
    tracksWeight: false,
    bodyweightLoadFactor: 0,
    instructions: { en: it.en, es: it.es },
    gifUrl: gifUrl ?? null,
    thumbnailURL: gifUrl ?? null,
    imageUrl: null,
    mediaURL: null,
    ownerId: null,
    version: 1,
    deleted: false,
    deletedAt: null,
  };
}

/** Throws on the invariants the test also checks, so a bad edit never reaches prod. */
function validateItems(items) {
  const ids = new Set(items.map((i) => i.docId));
  if (ids.size !== items.length) throw new Error("Duplicate docId in ITEMS.");
  for (const it of items) {
    if (it.en.length !== it.es.length) throw new Error(`Step count mismatch for ${it.docId}`);
    if (it.en.length < 3 || it.en.length > 5) throw new Error(`${it.docId}: 3–5 steps expected, got ${it.en.length}`);
    if (!it.muscleGroups.includes(PRIMARY)) throw new Error(`${it.docId}: muscleGroups must include ${PRIMARY}`);
    if (it.metric !== "reps" && it.metric !== "time") throw new Error(`${it.docId}: metric must be reps|time`);
  }
}

function loadEnv() {
  const p = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

function initAdmin() {
  const { initializeApp, cert, getApps } = require("firebase-admin/app");
  const projectId = process.env.NEXT_PUBLIC_GC_FITNESS_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.GC_FITNESS_FIREBASE_ADMIN_CLIENT_EMAIL;
  const pk = process.env.GC_FITNESS_FIREBASE_ADMIN_PRIVATE_KEY;
  if (!projectId || !clientEmail || !pk) throw new Error("Missing admin env vars (GC_FITNESS_FIREBASE_ADMIN_* in .env.local).");
  if (getApps()[0]) return getApps()[0];
  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey: Buffer.from(pk, "base64").toString("utf8") }),
    storageBucket: process.env.NEXT_PUBLIC_GC_FITNESS_FIREBASE_STORAGE_BUCKET ?? `${projectId}.firebasestorage.app`,
  });
}

/** Local path of the optional ping-pong preview for one doc id. */
function localGifPath(docId) {
  return path.join(ASSETS, `${docId}.gif`);
}

/** Uploads (once) an optional per-docId gif and returns its download URL, or null when
 * no local asset exists — media is optional (SF Symbol fallback). */
async function resolveOptionalGifUrl(bucket, docId, dryRun) {
  const { getDownloadURL } = require("firebase-admin/storage");
  const local = localGifPath(docId);
  if (!fs.existsSync(local)) return null;
  const dst = `exercises/library-gifs/${docId}.gif`;
  const [exists] = await bucket.file(dst).exists();
  if (!exists && !dryRun) {
    await bucket.upload(local, { destination: dst, metadata: { contentType: "image/gif" } });
    console.log(`  uploaded ${dst}`);
  }
  if (dryRun && !exists) return "(dry-run: would upload gif)";
  return getDownloadURL(bucket.file(dst));
}

/** normalizedName(stripParenthetical(name)) → doc id, over every LIVE ownerless doc. */
async function loadLiveStandardNames(db) {
  const snap = await db.collection(COLLECTION).where("ownerId", "==", null).get();
  const byName = new Map();
  for (const d of snap.docs) {
    const data = d.data();
    if (!isLive(data)) continue;
    const name = data.name && typeof data.name === "object" ? data.name : { en: data.name };
    for (const raw of [name.en, name.es]) {
      const key = normalizedName(stripParenthetical(raw));
      if (!key) continue;
      if (!byName.has(key)) byName.set(key, new Set());
      byName.get(key).add(d.id);
    }
  }
  return byName;
}

async function createMissing(db, bucket, { dryRun, allowTwins }) {
  const { FieldValue } = require("firebase-admin/firestore");
  validateItems(ITEMS);
  const liveNames = await loadLiveStandardNames(db);
  console.log(`\nAdding ${ITEMS.length} mobility exercises${dryRun ? "  [DRY RUN]" : ""}\n`);
  let created = 0;
  let skipped = 0;
  for (const it of ITEMS) {
    const ref = db.collection(COLLECTION).doc(it.docId);
    const existing = await ref.get();
    if (existing.exists) {
      console.log(`· ${it.docId} already exists — skipped (never overwritten).`);
      skipped += 1;
      continue;
    }
    const twins = new Set();
    for (const raw of [it.name.en, it.name.es]) {
      for (const id of liveNames.get(normalizedName(stripParenthetical(raw))) ?? []) {
        if (id !== it.docId) twins.add(id);
      }
    }
    if (twins.size > 0 && !allowTwins) {
      console.log(`! ${it.docId} — a live standard doc already has this name: ${[...twins].join(", ")}. Skipped (re-run with --allow-twins to force).`);
      skipped += 1;
      continue;
    }
    const gifUrl = await resolveOptionalGifUrl(bucket, it.docId, dryRun);
    const doc = buildDoc(it, gifUrl);
    if (dryRun) {
      console.log(`[DRY RUN] would create ${it.docId} — ${it.name.en} · ${it.metric} · ${it.muscleGroups.join(",")} (gif: ${gifUrl ?? "none → SF Symbol"})`);
      created += 1;
      continue;
    }
    await ref.set({ ...doc, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    console.log(`✓ Created ${it.docId} — ${it.name.en} (gif: ${gifUrl ?? "none → SF Symbol"}).`);
    created += 1;
  }
  console.log(`\n${dryRun ? "Would create" : "Created"} ${created}, skipped ${skipped}.\n`);
}

async function retag(db, { dryRun }) {
  const { FieldValue } = require("firebase-admin/firestore");
  const targets = [...RETAG_TARGETS, ...RETAG_LEGACY_TARGETS];
  console.log(`\nRetagging ${targets.length} docs with "${PRIMARY}"${dryRun ? "  [DRY RUN]" : ""}\n`);
  for (const id of targets) {
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      console.log(`! ${id} does not exist in prod — nothing to retag (run sync-standard-exercise-library.ts first).`);
      continue;
    }
    if (!isLive(snap.data())) {
      console.log(`· ${id} is deleted/merged (mergedInto: ${snap.get("mergedInto") ?? "-"}) — skipped.`);
      continue;
    }
    const groups = Array.isArray(snap.get("muscleGroups")) ? snap.get("muscleGroups") : [];
    if (groups.includes(PRIMARY)) {
      console.log(`· ${id} already has ${PRIMARY} — skipped.`);
      continue;
    }
    if (dryRun) {
      console.log(`[DRY RUN] would arrayUnion ${PRIMARY} on ${id} (now: ${groups.join(",")})`);
      continue;
    }
    await ref.update({ muscleGroups: FieldValue.arrayUnion(PRIMARY), updatedAt: FieldValue.serverTimestamp() });
    console.log(`✓ ${id}: muscleGroups += ${PRIMARY}`);
  }
  console.log("");
}

/** Every outcome of `attachDecision`, in the order the checks run. */
const ATTACH_DECISIONS = Object.freeze(["skip:missing", "skip:not-live", "skip:has-media", "skip:no-local-gif", "attach"]);

/**
 * 2.4.2 — pure decision for `--attach-gifs` on one ITEM. Checks in order: the doc exists,
 * it is live, it has NO media yet (an existing gifUrl always wins — never overwritten), and
 * a local GIF exists. Only then "attach".
 */
function attachDecision({ exists, data, hasLocalGif }) {
  if (!exists) return "skip:missing";
  if (!isLive(data)) return "skip:not-live";
  if (typeof data.gifUrl === "string" && data.gifUrl.trim() !== "") return "skip:has-media";
  if (!hasLocalGif) return "skip:no-local-gif";
  return "attach";
}

/** `--attach-gifs`: upload + set gifUrl/thumbnailURL on existing live ITEM docs with no media. */
async function attachGifs(db, bucket, { dryRun }) {
  const { FieldValue } = require("firebase-admin/firestore");
  console.log(`\nAttaching GIFs to ${ITEMS.length} mobility exercises${dryRun ? "  [DRY RUN]" : ""}\n`);
  let attached = 0;
  let skipped = 0;
  for (const it of ITEMS) {
    const ref = db.collection(COLLECTION).doc(it.docId);
    const snap = await ref.get();
    const decision = attachDecision({
      exists: snap.exists,
      data: snap.exists ? snap.data() : null,
      hasLocalGif: fs.existsSync(localGifPath(it.docId)),
    });
    if (decision === "skip:missing") {
      console.log(`! ${it.docId} does not exist — run without flags first to create it.`);
      skipped += 1;
      continue;
    }
    if (decision === "skip:not-live") {
      console.log(`· ${it.docId} is deleted/merged — skipped.`);
      skipped += 1;
      continue;
    }
    if (decision === "skip:has-media") {
      console.log(`· ${it.docId} already has media — skipped.`);
      skipped += 1;
      continue;
    }
    if (decision === "skip:no-local-gif") {
      console.log(`· ${it.docId} no local gif → skipped.`);
      skipped += 1;
      continue;
    }
    const gifUrl = await resolveOptionalGifUrl(bucket, it.docId, dryRun);
    if (!gifUrl) {
      // Race: the file vanished between the decision and the upload.
      console.log(`· ${it.docId} no local gif → skipped.`);
      skipped += 1;
      continue;
    }
    if (dryRun) {
      console.log(`[DRY RUN] would set gifUrl + thumbnailURL on ${it.docId} (${gifUrl})`);
      attached += 1;
      continue;
    }
    // Only the media pair + updatedAt: imageUrl and every other field stay as they are.
    await ref.update({ gifUrl, thumbnailURL: gifUrl, updatedAt: FieldValue.serverTimestamp() });
    console.log(`✓ ${it.docId}: gif attached`);
    attached += 1;
  }
  console.log(`\n${dryRun ? "Would attach" : "Attached"} ${attached}, skipped ${skipped}.\n`);
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const allowTwins = args.includes("--allow-twins");
  const doRetag = args.includes("--retag");
  const doAttach = args.includes("--attach-gifs");
  if (doAttach && doRetag) throw new Error("--attach-gifs and --retag are separate passes — run them one at a time.");
  loadEnv();
  initAdmin();
  const { getFirestore } = require("firebase-admin/firestore");
  const { getStorage } = require("firebase-admin/storage");
  const db = getFirestore();
  if (doRetag) {
    await retag(db, { dryRun });
    return;
  }
  if (doAttach) {
    await attachGifs(db, getStorage().bucket(), { dryRun });
    return;
  }
  await createMissing(db, getStorage().bucket(), { dryRun, allowTwins });
}

module.exports = { ITEMS, RETAG_TARGETS, RETAG_LEGACY_TARGETS, PRIMARY, buildDoc, validateItems, normalizedName, stripParenthetical, isLive, attachGifs, attachDecision, ATTACH_DECISIONS };

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
