/// Typed input for `POST /api/missions`, validated by the framework.
/// `room_id` absent (or empty) means "Auto Orchestrate".
#[laravel::input]
#[validate(anyone)]
pub struct CreateMissionInput {
    #[validate(required, max_length(120))]
    pub title: String,

    #[validate(required, max_length(2000))]
    pub description: String,

    #[validate(required, one_of("Low", "Normal", "High", "Critical"))]
    pub priority: String,

    #[validate(max_length(10))]
    pub deadline: Option<String>,

    #[validate(max_length(64))]
    pub room_id: Option<String>,
}

impl CreateMissionInput {
    /// Deadline must be a real calendar date `YYYY-MM-DD` when present.
    /// `Valid<T>` rules above cannot express the shape, so the handler
    /// checks this and aborts 422. Shape alone is not enough: month 13
    /// or day 45 must also fail (see D1 — `2026-13-45` used to slip
    /// through as a valid mission).
    pub fn deadline_is_valid(&self) -> bool {
        let Some(d) = self.deadline.as_deref() else {
            return true;
        };
        let b = d.as_bytes();
        if d.len() != 10 || b[4] != b'-' || b[7] != b'-' {
            return false;
        }
        if !b
            .iter()
            .enumerate()
            .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
        {
            return false;
        }
        let num = |from: usize, to: usize| -> u32 { d[from..to].parse().unwrap_or(0) };
        let year = num(0, 4);
        let month = num(5, 7);
        let day = num(8, 10);
        if !(1..=12).contains(&month) {
            return false;
        }
        let leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
        let max_day = match month {
            1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
            4 | 6 | 9 | 11 => 30,
            2 => {
                if leap {
                    29
                } else {
                    28
                }
            }
            _ => 0,
        };
        (1..=max_day).contains(&day)
    }

    /// Normalise an empty room string to "auto".
    pub fn room(&self) -> Option<String> {
        self.room_id
            .as_deref()
            .map(str::trim)
            .filter(|r| !r.is_empty())
            .map(str::to_string)
    }
}
