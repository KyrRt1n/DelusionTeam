import { useState } from "react";

import chickenPhoto from "../../assets/images/chicken-buckwheat.webp";
import omelettePhoto from "../../assets/images/tuna-omelette.webp";
import type { PlanDish } from "../../features/mealPlan/mealPlanClient.js";
import { AppIcon } from "../ui/AppIcon.js";

const photos = import.meta.glob<string>("../../assets/images/dishes/*.avif", { eager: true, import: "default" });
const photo = (name: string) => photos[`../../assets/images/dishes/${name}.avif`];

// Plan responses carry the title and a per-plan dish UUID, so saved plans use the title too.
const recipePhotos = new Map([
  ["куряче філе з гречкою та овочами", chickenPhoto],
  ["омлет з тунцем та зеленню", omelettePhoto],
  ["сирна запіканка в мікрохвильовці", photo("cottage-cheese-bake")],
  ["вівсянка з бананом на молоці", photo("oatmeal-banana")],
  ["паста з томатним соусом", photo("pasta-tomato")],
  ["куряче стегно з картоплею в духовці", photo("oven-chicken-potatoes")],
  ["рис з овочами в мікрохвильовці", photo("rice-vegetables-microwave")],
  ["рис з куркою та овочами", photo("chicken-rice-vegetables")],
  ["гречка з печерицями та цибулею", photo("buckwheat-mushrooms")],
  ["сирники на сковороді", photo("syrnyky")],
  ["курячий суп з макаронами", photo("chicken-noodle-soup")],
  ["хек з овочами в духовці", photo("oven-hake-vegetables")],
  ["омлет з молоком у мікрохвильовці", photo("microwave-omelette")],
  ["смузі з бананом, йогуртом і вівсянкою", photo("banana-oat-smoothie")],
  ["овочеве рагу в мультиварці", photo("slow-cooker-vegetable-stew")],
  ["курячі стегна в аерогрилі", photo("air-fryer-chicken-thighs")],
  ["салат з яйцем, огірками та помідорами", photo("egg-vegetable-salad")],
  ["сирники з бананом", photo("klopotenko-banana-syrnyky")],
  ["рисова каша на молоці", photo("klopotenko-rice-milk-porridge")],
  ["тости з яйцем скрамбл", photo("klopotenko-scrambled-egg-toast")],
  ["французький омлет із сиром", photo("klopotenko-french-omelette-cheese")],
  ["куряче філе у вершковому соусі", photo("klopotenko-chicken-cream-sauce")],
  ["смажене куряче філе з лимоном", photo("klopotenko-lemon-chicken")],
  ["рублені котлети з курки", photo("klopotenko-chopped-chicken-cutlets")],
  ["паста з червоною сочевицею", photo("klopotenko-lentil-pasta")],
  ["салат з тунцем і кукурудзою", photo("klopotenko-tuna-corn-salad")],
  ["курячі крильця в соєво-медовому соусі", photo("klopotenko-soy-honey-wings")],
]);

const slotPhotos = {
  breakfast: photo("breakfast"),
  lunch: photo("lunch"),
  dinner: photo("dinner"),
  snack: photo("banana-oat-smoothie"),
};

function DishPhotoImage({ recipe, fallback }: { recipe: string | undefined; fallback: string | undefined }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [recipe, fallback].find((candidate) => candidate && !failed.includes(candidate));
  if (!src) return <div className="plan-meal-photo plan-meal-photo--empty" aria-hidden="true"><AppIcon name="cooking" size={40} /></div>;

  return (
    <div className="plan-meal-photo">
      <img src={src} alt="" loading="lazy" onError={() => setFailed((previous) => [...previous, src])} />
      {src !== recipe && <small>Ілюстративне фото</small>}
    </div>
  );
}

export default function DishPhoto({ dish }: { dish: PlanDish }) {
  const title = dish.title.normalize().trim().replace(/\s+/g, " ").toLocaleLowerCase("uk");
  const recipe = dish.source === "codex" ? undefined : recipePhotos.get(title);
  const fallback = slotPhotos[dish.mealSlot];
  return <DishPhotoImage key={`${recipe ?? ""}:${fallback ?? ""}`} recipe={recipe} fallback={fallback} />;
}
