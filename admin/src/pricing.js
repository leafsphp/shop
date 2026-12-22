// The same rule the server uses: a quantity price applies from its `min`
// up, and the largest one reached wins. The server always has the last word.
export const priceFor = (product, quantity) => {
    let price = Number(product.price);
    let reached = 0;

    for (const tier of product.price_tiers ?? []) {
        if (tier.min > reached && quantity >= tier.min) {
            reached = tier.min;
            price = Number(tier.price);
        }
    }

    return price;
};

// the next quantity price the buyer has not reached yet, if there is one
export const nextTier = (product, quantity) =>
    [...(product.price_tiers ?? [])].sort((a, b) => a.min - b.min).find((tier) => tier.min > quantity) ?? null;
