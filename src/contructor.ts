import * as PhpParser from "php-parser";
import * as PHP from './php';
import * as Formatter from './php_formatter';
import * as PropIr from './php_props_ir';

const code: string = `<?php
declare(strict_types=1);

namespace Models\Gamification\Achievements\Awarders;

use Models\Entities\User\UserDto;
use Models\GameStats\Visits\UserPlayedGames;
use Models\Gamification\Dto\AchievementEnum;
use Models\Gamification\UserGamificationProfile;
use Models\Gamification\Repositories\AchievementRepository;
use Models\Gamification\Achievements\AchievementsQueueWriter;
use Models\Gamification\Achievements\Awarders\AchievementHelper;
use Models\Repositories\User\UserRepository;

readonly class PlayedGamesAchievementAwarder {
	private const array PLAYED_GAMES_ACHIEVEMENTS = [
		AchievementEnum::PLAYED_FIRST_GAME,
		AchievementEnum::PLAYED_10_GAMES,
		AchievementEnum::PLAYED_100_GAMES,
		AchievementEnum::PLAYED_1000_GAMES,
		AchievementEnum::PLAYED_ALL_GAMES,
	];

	private UserPlayedGames $userPlayedGames;
	private AchievementHelper $achievementHelper;
	private AchievementRepository $achievementRepository;
	private UserGamificationProfile $userGamificationProfile;
	private AchievementsQueueWriter $achievementsQueueWriter;

	public function __construct() {
	}

	public function award(UserDto $user): void {
		$achIdList = array_column(
			$this->userGamificationProfile->getIssuedUserAchievements($user),
			column_key: 'achievementId',
		);
		$min = null;

		foreach (self::PLAYED_GAMES_ACHIEVEMENTS as $achId) {
			// $a = $this->achievementHelper-
		}



		$min = $this->achievementHelper->findNotIssuedAchievementWithMinSteps(
			self::PLAYED_GAMES_ACHIEVEMENTS,
			$achIdList,
		);

		if ($min === null) {
			return;
		}
		$this->achievementsQueueWriter->write($user, $min->id);
	}
}
`;

const parser = new (PhpParser as any).Engine({
	parser: { php8: true, extractDoc: true },
	ast: { withPositions: true, withSource: false },
});
const ast = parser.parseCode(code);
const cl: PHP.FoundClass = PHP.findPhpClasses(ast)[0];
const props = PHP.findClassProperties(cl);
const cr = PHP.makeEmptyConstructorAst();

for (let prop of props) {
	const ir = PropIr.makePropertyIr(prop);
	PHP.addAssignmentToConstructor(cr, prop.name, ir);
}

console.log(Formatter.constructorToString(cr));

// const cr = PHP.findConstructorInClass(cl);

// if (cr === null) throw new Error('Construct not found');

// console.log(Formatter.constructorToString(cr));
// const pro = PHP.findClassProperties(cl);

// for (let prop of pro) {
// 	const ir = PropIr.makePropertyIr(prop);
// 	PHP.addAssignmentToConstructor(cr, prop.name, ir);
// }

// console.log(Formatter.constructorToString(cr));

// console.log(pro);

// console.log(cl);
// const cr = PHP.findConstructorInClass(cl);

// if (cr === null) throw new Error('Construct not found');

// console.log(cr.methodNode.body.children[4]);
// console.log(Formatter.constructorToString(cr));

// // di()->get(UserRepository::class)
// const complexValueExpr = {
//   kind: "call",
//   what: {
//     kind: "propertylookup",               // (...)->get
//     what: {
//       kind: "call",                       // di()
//       what: { kind: "name", name: "di" },
//       arguments: []
//     },
//     offset: { kind: "identifier", name: "get" }
//   },
//   arguments: [
//     {
//       kind: "classconstant",              // UserRepository::class
//       class: { kind: "name", name: "UserRepository" },
//       name: "class"
//     }
//   ]
// };


// PHP.addAssignmentToConstructor(cr, "userRepository",complexValueExpr);

// console.log(Formatter.constructorToString(cr));