import { Text } from "@mantine/core";

import LocalizedFiatDisplay from "../LocalizedFiatDisplay";

type UserAssetItemQuantityPriceSummaryProps = {
  workingQuantity: number;
  workingPrice: number;
  originalQuantity?: number;
  originalPrice: number;
};

export const UserAssetItemQuantityPriceSummary = ({
  workingQuantity,
  workingPrice,
  originalQuantity,
  originalPrice,
}: UserAssetItemQuantityPriceSummaryProps) => {
  const workingValue = workingQuantity * workingPrice;
  const originalValue = (originalQuantity || 0) * originalPrice;
  const valuedDiffers: boolean =
    originalValue > 0 && workingValue?.toFixed(2) !== originalValue?.toFixed(2);

  return (
    <div>
      {/* Always takes up its line, so the rows below don't move when an edit
          makes it appear. */}
      <Text
        fz="xs"
        c="dimmed"
        style={{ visibility: valuedDiffers ? undefined : "hidden" }}
        aria-hidden={!valuedDiffers}
      >
        = <LocalizedFiatDisplay valueUSD={originalValue} /> ➔
      </Text>
      <Text style={{ display: "block" }}>
        <LocalizedFiatDisplay valueUSD={workingValue} includeCurrencyCode />
      </Text>
    </div>
  );
};

export default UserAssetItemQuantityPriceSummary;
