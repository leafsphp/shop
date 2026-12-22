<?php

namespace Leaf\Shop\Services;

/**
 * Draws Code 128 barcodes as SVG, so a product with only a SKU can still
 * get a label any ordinary scanner reads. No image library needed.
 */
class Barcode
{
    /** Bar and space widths for each Code 128 value, bar first */
    protected const PATTERNS = [
        '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
        '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
        '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
        '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
        '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
        '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
        '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
        '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
        '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
        '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
        '114131', '311141', '411131', '211412', '211214', '211232',
    ];

    protected const START_B = 104;
    protected const STOP = '2331112';

    /**
     * Can this text be printed? Code 128 set B covers plain keyboard characters.
     */
    public static function supports(string $text): bool
    {
        return $text !== '' && strlen($text) <= 40 && preg_match('/^[\x20-\x7E]+$/', $text) === 1;
    }

    /**
     * The values to draw: start, one per character, then the check value
     */
    public static function values(string $text): array
    {
        $values = [static::START_B];
        $sum = static::START_B;

        foreach (str_split($text) as $position => $character) {
            $value = ord($character) - 32;
            $values[] = $value;
            $sum += $value * ($position + 1);
        }

        $values[] = $sum % 103;

        return $values;
    }

    /**
     * An SVG barcode, or an empty string for text that cannot be encoded.
     * It scales to its container, so set the size with CSS.
     */
    public static function svg(string $text, int $height = 50): string
    {
        if (!static::supports($text)) {
            return '';
        }

        $widths = '';

        foreach (static::values($text) as $value) {
            $widths .= static::PATTERNS[$value];
        }

        $widths .= static::STOP;

        $quiet = 10;
        $x = $quiet;
        $bars = '';

        foreach (str_split($widths) as $index => $width) {
            $width = (int) $width;

            if ($index % 2 === 0) {
                $bars .= "<rect x=\"$x\" y=\"0\" width=\"$width\" height=\"$height\"/>";
            }

            $x += $width;
        }

        $total = $x + $quiet;
        $label = htmlspecialchars($text, ENT_QUOTES, 'UTF-8');

        return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 $total $height\" preserveAspectRatio=\"none\" role=\"img\" aria-label=\"Barcode $label\" shape-rendering=\"crispEdges\">"
            . "<rect width=\"$total\" height=\"$height\" fill=\"#fff\"/><g fill=\"#000\">$bars</g></svg>";
    }
}
