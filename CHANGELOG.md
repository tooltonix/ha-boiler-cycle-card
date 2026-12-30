# Changelog

## [0.4.0](https://github.com/tooltonix/ha-boiler-cycle-card/compare/v0.3.0...v0.4.0) (2026-12-30)

With a gas meter, the card shows the gas for each day, week, month and year. With an outdoor sensor too, it shows gas per degree day, so that cold and mild weeks can be compared.


### Features

* show gas and gas per degree day ([#12](https://github.com/tooltonix/ha-boiler-cycle-card/issues/12)) ([0c2403b](https://github.com/tooltonix/ha-boiler-cycle-card/commit/0c2403b26d9fe396cc8c63aa2f70cd1826b559bd))

## [0.3.0](https://github.com/tooltonix/ha-boiler-cycle-card/compare/v0.2.0...v0.3.0) (2026-12-30)

Why does it short-cycle? For each cycling phase, the card now says what the data show: hot water just before, more heat than the radiators take, mild weather, or a fixed waiting time. It also says what you can check.


### Features

* name likely causes of cycling phases ([#10](https://github.com/tooltonix/ha-boiler-cycle-card/issues/10)) ([e8489c3](https://github.com/tooltonix/ha-boiler-cycle-card/commit/e8489c3908102724eab417d3f2c6e1318e19b86e))

## [0.2.0](https://github.com/tooltonix/ha-boiler-cycle-card/compare/v0.1.0...v0.2.0) (2026-12-30)

Is it getting better? The chart now also shows weeks, months and years. A new section compares the last days with those before, or the days before and after you changed something.


### Features

* add weeks, months, years and a comparison ([#8](https://github.com/tooltonix/ha-boiler-cycle-card/issues/8)) ([e554e33](https://github.com/tooltonix/ha-boiler-cycle-card/commit/e554e33f7a9ea385290a14ed2cf4a7c863c7f6cd))

## 0.1.0 (2026-12-30)

First version. The card rates how long the burner of your gas boiler runs per start, and shows the last 24 hours and the last 7 or 30 days. It needs EMS-ESP with MQTT discovery, or entities chosen by hand. It only reads.


### Features

* add the calculations and the EMS-ESP source ([#4](https://github.com/tooltonix/ha-boiler-cycle-card/issues/4)) ([b520f5d](https://github.com/tooltonix/ha-boiler-cycle-card/commit/b520f5d814f778f6b846ea9f70fc8157b63b55d8))
* add the card ([#5](https://github.com/tooltonix/ha-boiler-cycle-card/issues/5)) ([b55c02f](https://github.com/tooltonix/ha-boiler-cycle-card/commit/b55c02fe44ae15e4c1c7be27a3e4eb4e9f24b14d))
