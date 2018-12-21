import {
  animate,
  state,
  style,
  transition,
  trigger,
  AUTO_STYLE
} from "@angular/animations";

/**
 * Created by ehog on 2017. 04. 05..
 */

export function accordionAnimations(time: number) {
  return [
    trigger("visibility", [
      state(
        "collapsed",
        style({
          height: "0px"
        })
      ),
      state(
        "expanded",
        style({
          height: AUTO_STYLE
        })
      ),
      transition("expanded <=> collapsed", animate(`${time}ms ease-in`)),
      transition("collapsed => expanded", animate(`${time}ms ease-out`))
    ]),
    trigger("chevronDir", [
      state(
        "collapsed",
        style({
          transform: "rotate(180deg)"
        })
      ),
      state(
        "expanded",
        style({
          transform: AUTO_STYLE
        })
      ),
      transition("expanded <=> collapsed", animate(`${time}ms ease-in`)),
      transition("collapsed => expanded", animate(`${time}ms ease-out`))
    ])
  ];
}

export const answerFadingAnimations = [
  trigger("visibility", [
    state(
      "collapsed",
      style({
        height: "0px",
        "padding-bottom": "0"
      })
    ),
    state(
      "expanded",
      style({
        height: AUTO_STYLE,
        "padding-bottom": "3px"
      })
    ),
    transition("expanded <=> collapsed", animate("500ms ease-in")),
    transition("collapsed => expanded", animate("500ms ease-out"))
  ])
];
