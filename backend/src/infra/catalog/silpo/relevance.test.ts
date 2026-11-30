import { describe, expect, it } from "vitest";
import { pickRelevant, scoreRelevance } from "./relevance.js";

// Product names below are real Silpo search results for these queries (branch check, 2026-11-30).
const pick = (ingredient: string, names: string[]) => pickRelevant(ingredient, names, (name) => name);

describe("pickRelevant on real Silpo search results", () => {
  it("banana: the fruit, not a banana yogurt, chips or dried banana", () => {
    expect(
      pick("банан", ["Біфідойогурт Активіа Манго-банан без цукру 0,5%", "Банан чіпси смажені", "Банан «Премія»® сушений цілий", "Банан"]),
    ).toEqual(["Банан"]);
  });

  it("chicken fillet: fillet in either word order, not a soup set", () => {
    expect(
      pick("куряче філе", ["Курячий бульйонний набір, нижня частина", "Куряче філе домашнє", "Філе куряче «Епікур» охолоджене, малий лоток"]),
    ).toEqual(["Куряче філе домашнє", "Філе куряче «Епікур» охолоджене, малий лоток"]);
  });

  it("red lentils: lentils even though they are dried, never red kiwi or red cabbage", () => {
    expect(pick("сочевиця червона", ["Ківі червоне", "Капуста червона", "Сочевиця червона сушена"])).toEqual(["Сочевиця червона сушена"]);
  });

  it("canned corn: corn, not a frozen vegetable mix", () => {
    expect(
      pick("кукурудза консервована", ["Суміш овочева Лімо Різотто з рисом швидкозаморожена", "Кукурудза Kwidzyn цукрова консервована"]),
    ).toEqual(["Кукурудза Kwidzyn цукрова консервована"]);
  });

  it("onion and cucumbers: fresh ones win over granulated and pickled", () => {
    expect(pick("цибуля ріпчаста", ["Цибуля PREMIA ріпчаста гранульована", "Цибуля ріпчаста жовта"])).toEqual(["Цибуля ріпчаста жовта"]);
    expect(pick("огірки", ["Огірки Верес мариновані гострі стерилізовані", "Огірок", "Огірки «Верес» мариновані"])).toEqual(["Огірок"]);
  });

  it("falls back to a dried or granulated form only when nothing plain is on the shelf", () => {
    expect(pick("цибуля ріпчаста", ["Цибуля PREMIA ріпчаста гранульована"])).toEqual(["Цибуля PREMIA ріпчаста гранульована"]);
  });

  it("never takes a different product made from the ingredient: pickled, smoked, Korean-style", () => {
    expect(pick("огірки", ["Огірки «Верес» мариновані"])).toEqual([]);
    expect(pick("печериці", ["Печериці мариновані"])).toEqual([]);
    expect(pick("куряче філе", ["Філе Алан куряче в/к в/ґ", "Філе куряче «Епікур» охолоджене"])).toEqual(["Філе куряче «Епікур» охолоджене"]);
    expect(pick("куряче філе", ["Філе Лавка традицій ЛеФіле Пікантне куряче сирокопчене"])).toEqual([]);
    expect(pick("куряче філе", ["Філе Лавка традицій Food factory куряче с/в"])).toEqual([]);
    expect(pick("морква", ["Морква по-корейськи з кунжутом Грінвіль", "Морква свіжа «Моркішка»"])).toEqual(["Морква свіжа «Моркішка»"]);
  });

  it("prefers plain products to flavoured ones", () => {
    expect(pick("масло вершкове", ["Масло вершкове Organic Milk з какао органічне 62%", "Масло вершкове Valio несолоне 82%"])).toEqual([
      "Масло вершкове Valio несолоне 82%",
    ]);
    expect(pick("оливкова олія", ["Олія оливкова Vivo Spray Extra Virgin спрей", "Олія оливкова Minerva Extra Virgin"])).toEqual([
      "Олія оливкова Minerva Extra Virgin",
    ]);
    expect(pick("оливкова олія", ["Олія оливкова DeCarlo з мандарином Extra Virgin", "Олія оливкова Minerva Extra Virgin"])).toEqual([
      "Олія оливкова Minerva Extra Virgin",
    ]);
  });

  it("knows a few synonyms: tomatoes, greens", () => {
    expect(pick("помідори", ["Помідори «Грінвіль» солоні", "Томат"])).toEqual(["Томат"]);
    expect(pick("зелень", ["Сухарики ХрумTeam Багет Сметана і зелень", "Петрушка «Премія»®"])).toEqual(["Петрушка «Премія»®"]);
  });

  it("prefers plain chicken thighs to thighs in sauce, and pasta named first", () => {
    expect(pick("курячі стегна", ["Курячі стегна в соусі теріякі", "Куряче стегно"])).toEqual(["Куряче стегно"]);
    expect(pick("макарони", ["Вироби макаронні La Pasta спіраль", "Макаронні вироби Barilla Фузіллі"])).toEqual([
      "Макаронні вироби Barilla Фузіллі",
    ]);
  });

  it("keeps processed forms when the ingredient asks for them", () => {
    expect(pick("філе куряче копчене", ["Філе куряче копчене", "Куряче філе домашнє"])).toEqual(["Філе куряче копчене"]);
  });

  it("returns nothing when no result is the ingredient", () => {
    expect(pick("банан", ["Біфідойогурт Активіа Манго-банан"])).toEqual([]);
    expect(pick("сочевиця червона", ["Ківі червоне"])).toEqual([]);
    expect(pick("банан", [])).toEqual([]);
  });
});

describe("scoreRelevance", () => {
  it("does not confuse short words", () => {
    expect(scoreRelevance("рис", "Рисове борошно").candidate).toBe(false);
    expect(scoreRelevance("рис", "Рис Attuale круглозернистий").candidate).toBe(true);
  });

  it("matches markers at the start of a word only", () => {
    expect(scoreRelevance("масло вершкове", "Масло вершкове Valio несолоне 82%").candidate).toBe(true);
    expect(scoreRelevance("помідори", "Помідори солоні").candidate).toBe(false);
  });

  it("treats apostrophes and case consistently", () => {
    expect(scoreRelevance("в'ялене м'ясо", "В’ялене М’ясо").candidate).toBe(true);
  });
});
