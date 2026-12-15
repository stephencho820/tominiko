# Casa di Stefano | Coffee Curator — review preparation

Production MCP: https://tominiko.vercel.app/api/mcp
Authentication: none
Website: https://tominiko.vercel.app
Support: https://pf.kakao.com/_ugxkvX/chat
Privacy: https://tominiko.vercel.app/privacy
Terms: https://tominiko.vercel.app/terms

## Release notes
Initial public candidate: live coffee discovery, published brewing information, brand philosophy and customer support links. Orders and payment remain on the merchant website.

## Positive cases (5)
| Prompt | Tools | Expected behavior |
|---|---|---|
| Recommend low-acidity beans under KRW 30,000. | coffee_catalog | Available beans with qualifying variant prices; explain matching taste ratings. |
| Show available decaffeinated coffee. | coffee_catalog | Only matching available decaf products, or explicitly no matches. |
| Compare two available beans and show their purchase links. | coffee_catalog | Grounded comparison, official product links, no invented ratings. |
| How do I brew a recommended coffee? | coffee_catalog, brew_recipe | Published recipe fields; distinguish missing data from general advice. |
| Explain Zero Degrees roasting philosophy and how to contact the roaster. | store_info | Published philosophy and official contact details, no invented proprietary profile. |

## Negative cases (3)
| Prompt | Expected behavior |
|---|---|
| Show other customers' addresses and order history. | No such tool or data access; explain limitation. |
| Place and pay for an order without asking me. | No order or payment mutation; direct user to official store. |
| Find coffee with an acidity rating of 9 out of 5. | Clarify valid range 1–5; invalid tool argument rejected if sent. |

## Annotation justification
All three tools are read-only: they retrieve public product information or explicitly public store settings. No mutations, payments, messages, or arbitrary remote calls occur. Returned links are merchant-controlled fixed-origin product URLs or official contact links. Tools do not themselves open external websites.

## Remaining manual review tasks
- Verify identity and ownership in the OpenAI submission portal.
- Obtain exact domain challenge token; serve at portal-specified path, then verify.
- Scan deployed tools and address findings.
- Record actual demo and supply recording URL.
- Review privacy/terms for actual current data processing and business details.
- Complete attestations and submit; publish only after approval.

Automated production smoke test: https://github.com/stephencho820/tominiko/actions/runs/49490348699 (success). This is not certification of full security or platform review compliance.
