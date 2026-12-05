# ausnut-measures.json: licence and source

**Source:** AUSNUT 2023 – Food measures (Excel, published August 2025), Food Standards Australia New Zealand.
https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/food-measures

**Licence:** © Food Standards Australia New Zealand. Used under Creative Commons Attribution 4.0 (CC BY 4.0), as set out in
FSANZ's copyright notice (https://www.foodstandards.gov.au/legal-policies/copyright). FSANZ does not endorse Apex.

**Changes made by Apex:** kept only measures for foods that are in `afcd-r3.json` (joined on the public food key);
left out density and millilitre rows and every measure whose fourth descriptor names a brand (third-party material);
joined the descriptors into one label; kept at most six measures per food; rounded grams to one decimal place.

Layout: `{"<public food key>": [["<measure>", <grams for one>], ...]}`, for example `"banana (medium)"`, 127.4.
Built with a one-off script from the original file; to rebuild, download the file above and repeat the steps listed here.
