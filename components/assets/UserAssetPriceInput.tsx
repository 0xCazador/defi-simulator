import { useEffect, useRef } from "react";
import { Indicator, TextInput } from "@mantine/core";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";

import { useFiatRates } from "../../hooks/useFiatData";
import { parsePriceInput } from "../../utils/parsePriceInput";
import { priceBounds, priceDecimals } from "../../utils/springControl";
import { AssetSpringControl } from "./AssetSpringControl";
import { ResetInputValueIcon } from "./ResetInputValueIcon";

type UserAssetPriceInputProps = {
  assetSymbol: string;
  workingPrice: number;
  originalPrice: number;
  /** Market price in USD; sizes the control's limits. */
  referencePrice: number;
  setAssetPriceInUSD: (symbol: string, price: number) => void;
};

export const UserAssetPriceInput = ({
  assetSymbol,
  workingPrice,
  originalPrice,
  referencePrice,
  setAssetPriceInUSD,
}: UserAssetPriceInputProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const { selectedCurrency, currentRate } = useFiatRates(false);
  const { i18n } = useLingui();

  const workingConvertedPrice = workingPrice * currentRate;
  const originalConvertedPrice = originalPrice * currentRate;

  const getPriceDecimals = (value: number) =>
    priceDecimals(
      value,
      new Intl.NumberFormat(i18n.locale, {
        style: "currency",
        currency: selectedCurrency,
      }).resolvedOptions().maximumFractionDigits ?? 2,
    );

  const formatPrice = (value: number) => {
    return new Intl.NumberFormat(i18n.locale, {
      style: "currency",
      currency: selectedCurrency,
      maximumFractionDigits: getPriceDecimals(value),
    }).format(value);
  };

  const formattedWorkingPrice: string = formatPrice(workingConvertedPrice);

  useEffect(() => {
    if (!formattedWorkingPrice) return;
    // the input is uncontrolled, but we need to support external "reset" functionality
    // and selected fiat currency changes
    if (
      inputRef.current &&
      inputRef.current.value !== formattedWorkingPrice &&
      inputRef.current !== document.activeElement // if input is focused, don't apply formatting
    ) {
      inputRef.current.value = formattedWorkingPrice;
    }
  }, [formattedWorkingPrice]);

  if (!selectedCurrency || !currentRate) return null;

  const convertValueToUSDAndSet = (symbol: string, value: number) => {
    const updatedValue = value / currentRate;
    setAssetPriceInUSD(symbol, updatedValue);
  };

  const handleChange = (value: number) => {
    if (value && value < 0) return;
    if (value === workingConvertedPrice) return;
    convertValueToUSDAndSet(assetSymbol, value);
  };

  const handleReset = () => {
    if (inputRef.current) {
      inputRef.current.value = formatPrice(originalConvertedPrice);
    }
    handleChange(originalConvertedPrice);
  };

  const { reference, max } = priceBounds(referencePrice * currentRate);

  const handleControlChange = (value: number) => {
    convertValueToUSDAndSet(assetSymbol, value);
    if (inputRef.current) {
      inputRef.current.value = formatPrice(value);
    }
  };

  const handleBlur = () => {
    if (inputRef.current) {
      inputRef.current.value = formatPrice(workingConvertedPrice);
    }
  };

  const resetIcon = (
    <ResetInputValueIcon
      originalValue={originalConvertedPrice}
      workingValue={workingConvertedPrice}
      formattedOriginalValue={formatPrice(originalConvertedPrice)}
      onClick={handleReset}
    />
  );

  return (
    <>
      <TextInput
        defaultValue={formattedWorkingPrice}
        label={t`${assetSymbol} Price (${selectedCurrency})`}
        labelProps={{ size: "sm" }}
        onChange={(e) =>
          handleChange(parsePriceInput(e.target.value, i18n.locale))
        }
        inputMode="decimal"
        autoComplete="off"
        onBlur={handleBlur}
        size="md"
        ref={inputRef}
        inputWrapperOrder={["label", "error", "input", "description"]}
        inputContainer={(children) => (
          <Indicator
            zIndex="3"
            disabled={!originalPrice || originalPrice === workingPrice}
            color="var(--sim-changed)"
          >
            {children}
          </Indicator>
        )}
        rightSection={resetIcon}
      />
      <AssetSpringControl
        label={t`${assetSymbol} Price (${selectedCurrency})`}
        value={workingConvertedPrice}
        valueText={formattedWorkingPrice}
        reference={reference}
        max={max}
        getMaxDecimals={getPriceDecimals}
        onChange={handleControlChange}
      />
    </>
  );
};

export default UserAssetPriceInput;
