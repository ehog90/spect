using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class QuestionAndAnswer
    {
        public Comment Question { get; }
        public Comment Answer { get; }

        public QuestionAndAnswer(Comment question, Comment answer)
        {
            Question = question;
            Answer = answer;
        }
    }
}