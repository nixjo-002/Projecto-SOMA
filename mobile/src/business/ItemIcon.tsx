import { memo } from "react";
import { Image } from "react-native";
import { iconFor, knownIcon, type IconKey } from "./itemMatching";

const artwork: Record<IconKey, number> = {
  berry: require("../../assets/items/berry.webp"),
  box: require("../../assets/items/box.webp"),
  bread: require("../../assets/items/bread.webp"),
  donut: require("../../assets/items/donut.webp"),
  croissant: require("../../assets/items/croissant.webp"),
  icecream: require("../../assets/items/icecream.webp"),
  brownie: require("../../assets/items/brownie.webp"),
  butter: require("../../assets/items/butter.webp"),
  cake: require("../../assets/items/cake.webp"),
  carrot: require("../../assets/items/carrot.webp"),
  cheese: require("../../assets/items/cheese.webp"),
  chocolate: require("../../assets/items/chocolate.webp"),
  coffee: require("../../assets/items/coffee.webp"),
  cookie: require("../../assets/items/cookie.webp"),
  cupcake: require("../../assets/items/cupcake.webp"),
  drink: require("../../assets/items/drink.webp"),
  egg: require("../../assets/items/egg.webp"),
  fish: require("../../assets/items/fish.webp"),
  flour: require("../../assets/items/flour.webp"),
  fruit: require("../../assets/items/fruit.webp"),
  honey: require("../../assets/items/honey.webp"),
  lemon: require("../../assets/items/lemon.webp"),
  meat: require("../../assets/items/meat.webp"),
  milk: require("../../assets/items/milk.webp"),
  mix: require("../../assets/items/mix.webp"),
  oil: require("../../assets/items/oil.webp"),
  plant: require("../../assets/items/plant.webp"),
  product: require("../../assets/items/product.webp"),
  sugar: require("../../assets/items/sugar.webp"),
  supply: require("../../assets/items/supply.webp"),
};
export const ItemIcon = memo(function ItemIcon({
  name,
  icon,
  kind = "product",
  size = 62,
}: {
  name: string;
  icon?: string | null;
  kind?: "supply" | "product";
  size?: number;
}) {
  const key = knownIcon(icon) ?? iconFor(name, kind);
  return (
    <Image accessible={false} fadeDuration={0} source={artwork[key]} style={{ width: size, height: size }} />
  );
});
